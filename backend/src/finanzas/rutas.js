import { Router } from 'express';
import { z } from 'zod';
import { requiereAdmin } from '../auth/middleware.js';
import { prisma } from '../db.js';
import { Prisma } from '../generated/prisma/client.ts';
import { auditar } from '../lib/auditoria.js';
import { montoPositivo } from '../lib/dinero.js';
import { ErrorApp, idDeRuta, noEncontrado, validar } from '../lib/errores.js';
import { diaLocal, finDelDia, inicioDelDia, offsetEn } from '../lib/fechas.js';
import { folio } from '../pedidos/estados.js';

const dia = z.iso.date();

/** Rango de días locales; por omisión, el mes en curso hasta hoy. */
const esquemaRango = z
  .object({ desde: dia.optional(), hasta: dia.optional() })
  .transform(({ desde, hasta }) => {
    const hoy = diaLocal();
    return { desde: desde ?? `${hoy.slice(0, 7)}-01`, hasta: hasta ?? hoy };
  })
  .refine((r) => r.desde <= r.hasta, { message: 'La fecha inicial debe ser anterior a la final.', path: ['desde'] });

const instantes = (r) => ({ gte: inicioDelDia(r.desde), lt: finDelDia(r.hasta) });
const dinero = (d) => new Prisma.Decimal(d ?? 0).toFixed(2);

const incluirMovimiento = {
  categoria: { select: { id: true, nombre: true } },
  pedido: { select: { id: true, paciente: true, consultorio: { select: { id: true, nombre: true } } } },
  registrado_por: { select: { id: true, nombre: true } },
  anulado_por: { select: { id: true, nombre: true } },
};
const serializar = (m) => ({ ...m, monto: dinero(m.monto), folio_pedido: m.pedido ? folio(m.pedido.id) : null });

const esquemaAlta = z.object({
  tipo: z.enum(['INGRESO', 'GASTO']),
  categoria_id: z.number().int().positive(),
  monto: montoPositivo,
  concepto: z.string().trim().min(3).max(255),
  fecha: dia,
});

const esquemaAnular = z.object({
  motivo: z.string().trim().min(3).max(255),
  // Opcional: el movimiento corregido. Hereda tipo y pedido del original.
  reemplazo: z
    .object({
      monto: montoPositivo,
      concepto: z.string().trim().min(3).max(255).optional(),
      fecha: dia.optional(),
      categoria_id: z.number().int().positive().optional(),
    })
    .optional(),
});

async function categoriaValida(tx, id, tipo) {
  const c = await tx.categorias_movimiento.findUnique({ where: { id } });
  if (!c?.activo || c.tipo !== tipo) {
    throw new ErrorApp(400, 'VALIDACION', 'La categoría no existe, está inactiva o no corresponde al tipo.', { categoria_id: ['No válida.'] });
  }
  return c;
}

export const rutasMovimientos = Router();
rutasMovimientos.use(requiereAdmin);

rutasMovimientos.get('/', async (req, res) => {
  const filtros = validar(
    z.object({
      tipo: z.enum(['INGRESO', 'COSTO_PRODUCCION', 'GASTO']).optional(),
      categoria_id: z.coerce.number().int().positive().optional(),
      pedido_id: z.coerce.number().int().positive().optional(),
      incluir_anulados: z.enum(['true', 'false']).default('false'),
      pagina: z.coerce.number().int().positive().default(1),
      por_pagina: z.coerce.number().int().min(1).max(200).default(50),
    }),
    req.query,
  );
  const rango = validar(esquemaRango, req.query);
  const where = {
    fecha: instantes(rango),
    ...(filtros.tipo ? { tipo: filtros.tipo } : {}),
    ...(filtros.categoria_id ? { categoria_id: filtros.categoria_id } : {}),
    ...(filtros.pedido_id ? { pedido_id: filtros.pedido_id } : {}),
    ...(filtros.incluir_anulados === 'true' ? {} : { vigente: true }),
  };
  const [total, movimientos] = await Promise.all([
    prisma.movimientos_financieros.count({ where }),
    prisma.movimientos_financieros.findMany({
      where,
      include: incluirMovimiento,
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
      skip: (filtros.pagina - 1) * filtros.por_pagina,
      take: filtros.por_pagina,
    }),
  ]);
  res.json({ movimientos: movimientos.map(serializar), total, pagina: filtros.pagina, por_pagina: filtros.por_pagina, rango });
});

// Movimientos manuales: ingresos o gastos sin pedido. Los de un pedido los crea la entrega.
rutasMovimientos.post('/', async (req, res) => {
  const d = validar(esquemaAlta, req.body);
  const m = await prisma.$transaction(async (tx) => {
    const c = await categoriaValida(tx, d.categoria_id, d.tipo);
    if (c.es_sistema) throw new ErrorApp(400, 'VALIDACION', 'Esa categoría la usa solo el sistema.', { categoria_id: ['No válida.'] });
    const creado = await tx.movimientos_financieros.create({
      data: { tipo: d.tipo, categoria_id: c.id, monto: d.monto, concepto: d.concepto, fecha: inicioDelDia(d.fecha), registrado_por_id: req.usuario.id },
      include: incluirMovimiento,
    });
    await auditar(req, 'MOVIMIENTO_CREADO', { entidad: 'movimientos_financieros', entidad_id: creado.id, detalle: { tipo: d.tipo, monto: d.monto } }, tx);
    return creado;
  });
  res.status(201).json({ movimiento: serializar(m) });
});

// Corregir = anular y crear otro. Nada se edita ni se borra.
rutasMovimientos.post('/:id/anular', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El movimiento');
  const { motivo, reemplazo } = validar(esquemaAnular, req.body);

  const resultado = await prisma.$transaction(async (tx) => {
    const [fila] = await tx.$queryRaw`SELECT id FROM movimientos_financieros WHERE id = ${id} FOR UPDATE`;
    if (!fila) throw noEncontrado('El movimiento');
    const original = await tx.movimientos_financieros.findUnique({ where: { id } });
    if (!original.vigente) throw new ErrorApp(409, 'YA_ANULADO', 'El movimiento ya estaba anulado.');

    const anulado = await tx.movimientos_financieros.update({
      where: { id },
      data: { vigente: null, anulado_en: new Date(), anulado_por_id: req.usuario.id, motivo_anulacion: motivo },
      include: incluirMovimiento,
    });
    let nuevo = null;
    if (reemplazo) {
      const categoria_id = reemplazo.categoria_id ?? original.categoria_id;
      if (categoria_id !== original.categoria_id) await categoriaValida(tx, categoria_id, original.tipo);
      nuevo = await tx.movimientos_financieros.create({
        data: {
          tipo: original.tipo,
          pedido_id: original.pedido_id,
          categoria_id,
          monto: reemplazo.monto,
          concepto: reemplazo.concepto ?? original.concepto,
          fecha: reemplazo.fecha ? inicioDelDia(reemplazo.fecha) : original.fecha,
          registrado_por_id: req.usuario.id,
          reemplaza_a_id: original.id,
        },
        include: incluirMovimiento,
      });
    }
    await auditar(req, 'MOVIMIENTO_ANULADO', {
      entidad: 'movimientos_financieros',
      entidad_id: id,
      detalle: { motivo, reemplazo_id: nuevo?.id ?? null },
    }, tx);
    return { anulado, nuevo };
  });
  res.json({ anulado: serializar(resultado.anulado), reemplazo: resultado.nuevo ? serializar(resultado.nuevo) : null });
});

// ---- Dashboard: las cifras de dinero salen solo de movimientos_financieros vigentes.
export const rutasDashboard = Router();
rutasDashboard.use(requiereAdmin);

rutasDashboard.get('/', async (req, res) => {
  const rango = validar(esquemaRango, req.query);
  const { gte, lt } = instantes(rango);
  const where = { vigente: true, fecha: { gte, lt } };
  // America/Mexico_City no tiene horario de verano desde 2022: un solo desfase basta
  // para agrupar por mes dentro del rango.
  const offset = offsetEn(lt);

  const [porTipo, porMes, porCategoria, porConsultorio, porEstado, entregados] = await Promise.all([
    prisma.movimientos_financieros.groupBy({ by: ['tipo'], where, _sum: { monto: true } }),
    prisma.$queryRaw`
      SELECT DATE_FORMAT(CONVERT_TZ(fecha, '+00:00', ${offset}), '%Y-%m') AS mes, tipo, SUM(monto) AS total
      FROM movimientos_financieros
      WHERE vigente = 1 AND fecha >= ${gte} AND fecha < ${lt}
      GROUP BY mes, tipo ORDER BY mes`,
    prisma.movimientos_financieros.groupBy({ by: ['categoria_id', 'tipo'], where, _sum: { monto: true } }),
    prisma.$queryRaw`
      SELECT c.id AS consultorio_id, c.nombre, SUM(m.monto) AS ingresos, COUNT(*) AS pedidos
      FROM movimientos_financieros m
      JOIN pedidos p ON p.id = m.pedido_id
      JOIN consultorios c ON c.id = p.consultorio_id
      WHERE m.vigente = 1 AND m.tipo = 'INGRESO' AND m.fecha >= ${gte} AND m.fecha < ${lt}
      GROUP BY c.id, c.nombre ORDER BY ingresos DESC LIMIT 10`,
    prisma.pedidos.groupBy({ by: ['estado_id'], _count: { _all: true } }),
    prisma.pedidos.count({ where: { entregado_en: { gte, lt } } }),
  ]);

  const suma = (tipo) => new Prisma.Decimal(porTipo.find((t) => t.tipo === tipo)?._sum.monto ?? 0);
  const ingresos = suma('INGRESO');
  const costos = suma('COSTO_PRODUCCION');
  const gastos = suma('GASTO');

  const meses = new Map();
  for (const f of porMes) {
    const m = meses.get(f.mes) ?? { mes: f.mes, ingresos: '0.00', costos: '0.00', gastos: '0.00' };
    m[{ INGRESO: 'ingresos', COSTO_PRODUCCION: 'costos', GASTO: 'gastos' }[f.tipo]] = dinero(f.total);
    meses.set(f.mes, m);
  }

  const [categorias, estados] = await Promise.all([
    prisma.categorias_movimiento.findMany({ select: { id: true, nombre: true } }),
    prisma.estados_pedido.findMany({ orderBy: { orden: 'asc' } }),
  ]);
  const nombreCategoria = new Map(categorias.map((c) => [c.id, c.nombre]));

  res.json({
    rango,
    totales: {
      ingresos: dinero(ingresos),
      costos: dinero(costos),
      gastos: dinero(gastos),
      utilidad: dinero(ingresos.minus(costos).minus(gastos)),
    },
    por_mes: [...meses.values()],
    por_categoria: porCategoria
      .map((c) => ({ categoria_id: c.categoria_id, nombre: nombreCategoria.get(c.categoria_id), tipo: c.tipo, total: dinero(c._sum.monto) }))
      .sort((a, b) => Number(b.total) - Number(a.total)),
    por_consultorio: porConsultorio.map((c) => ({ consultorio_id: c.consultorio_id, nombre: c.nombre, ingresos: dinero(c.ingresos), pedidos: Number(c.pedidos) })),
    pedidos: {
      por_estado: estados.map((e) => ({ clave: e.clave, nombre: e.nombre, total: porEstado.find((p) => p.estado_id === e.id)?._count._all ?? 0 })),
      entregados_en_rango: entregados,
    },
  });
});

import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { filtroConsultorio, requiereAdmin, requiereSesion } from '../auth/middleware.js';
import { prisma } from '../db.js';
import { tamanoObjeto, urlDescarga, urlSubida } from '../lib/almacenamiento.js';
import { auditar } from '../lib/auditoria.js';
import { ErrorApp, idDeRuta, noEncontrado, validar } from '../lib/errores.js';
import { diaLocal, primeraFechaEntrega } from '../lib/fechas.js';
import { notificarAdmins } from '../notificaciones/servicio.js';
import {
  categoriaArchivo,
  esquemaAgenda,
  esquemaAlta,
  esquemaArchivo,
  esquemaCancelar,
  esquemaEdicion,
  esquemaEstado,
  esquemaLista,
  esquemaPrecios,
  filtroCategoria,
  LIMITES_ARCHIVOS,
  piezasDeTexto,
} from './esquemas.js';
import { cambiarEstado, folio } from './estados.js';
import { aFechaBD, deFechaBD, detalleSegunTipo, diasLlenos, exigirCupo, exigirFechaValida, feriadosEntre, piezasOTotal } from './reglas.js';

const incluirResumen = {
  estado: { select: { clave: true, nombre: true } },
  tipo_protesis: { select: { id: true, nombre: true } },
  consultorio: { select: { id: true, nombre: true } },
};

/** El costo de producción es interno del laboratorio: el consultorio nunca lo ve. */
function serializar(p, usuario) {
  const { costo_produccion, ...resto } = p;
  return {
    ...resto,
    folio: folio(p.id),
    piezas: piezasDeTexto(p.piezas),
    ...(usuario.rol === 'ADMIN' ? { costo_produccion } : {}),
  };
}

/** Busca el pedido dentro del alcance del usuario. Si es de otro consultorio, responde 404. */
async function pedidoVisible(req, id, include) {
  const p = await prisma.pedidos.findFirst({ where: { id, ...filtroConsultorio(req.usuario) }, include });
  if (!p) throw noEncontrado('El pedido');
  return p;
}

async function tipoActivo(id) {
  const t = await prisma.tipos_protesis.findUnique({ where: { id } });
  if (!t?.activo) throw new ErrorApp(400, 'VALIDACION', 'El tipo de prótesis no existe o está inactivo.', { tipo_protesis_id: ['No válido.'] });
  return t;
}

export const rutasPedidos = Router();
rutasPedidos.use(requiereSesion());

rutasPedidos.get('/', async (req, res) => {
  const f = validar(esquemaLista, req.query);
  const where = {
    ...(f.estado ? { estado: { clave: f.estado } } : {}),
    ...(f.q ? { paciente: { contains: f.q } } : {}),
    ...(req.usuario.rol === 'ADMIN' && f.consultorio_id ? { consultorio_id: f.consultorio_id } : {}),
    ...filtroConsultorio(req.usuario), // al final: un CONSULTORIO no puede pedir otro consultorio_id
  };
  const [total, pedidos] = await Promise.all([
    prisma.pedidos.count({ where }),
    prisma.pedidos.findMany({
      where,
      include: incluirResumen,
      orderBy: { id: 'desc' },
      skip: (f.pagina - 1) * f.por_pagina,
      take: f.por_pagina,
    }),
  ]);
  res.json({ pedidos: pedidos.map((p) => serializar(p, req.usuario)), total, pagina: f.pagina, por_pagina: f.por_pagina });
});

// Qué fechas de entrega se pueden elegir: la primera posible y los días sin cupo del rango.
// Con pedido_id, la primera fecha se cuenta desde el ingreso de ese pedido y su propia
// fecha no cuenta contra el cupo (para editarlo).
rutasPedidos.get('/agenda', async (req, res) => {
  const f = validar(esquemaAgenda, req.query);
  const ingreso = f.pedido_id ? (await pedidoVisible(req, f.pedido_id)).creado_en : new Date();
  res.json({
    minima: primeraFechaEntrega(diaLocal(ingreso)),
    limite_por_dia: config.ENTREGAS_POR_DIA,
    llenos: await diasLlenos(f.desde, f.hasta, f.pedido_id),
    feriados: feriadosEntre(f.desde, f.hasta),
  });
});

rutasPedidos.post('/', async (req, res) => {
  const datos = validar(esquemaAlta, req.body);
  let consultorio_id = req.usuario.consultorio_id;
  if (req.usuario.rol === 'ADMIN') {
    if (!datos.consultorio_id) throw new ErrorApp(400, 'VALIDACION', 'Indica el consultorio.', { consultorio_id: ['Requerido.'] });
    const c = await prisma.consultorios.findUnique({ where: { id: datos.consultorio_id } });
    if (!c?.activo) throw new ErrorApp(400, 'VALIDACION', 'El consultorio no existe o está dado de baja.', { consultorio_id: ['No válido.'] });
    consultorio_id = c.id;
  }
  const tipo = await tipoActivo(datos.tipo_protesis_id);
  const detalle = { ...detalleSegunTipo(tipo, datos), ...piezasOTotal(datos) };
  exigirFechaValida(datos.fecha_entrega_solicitada, diaLocal());
  const { consultorio_id: _ignorado, tipo_protesis_id, fecha_entrega_solicitada, ...campos } = datos; // eslint-disable-line no-unused-vars

  const pedido = await prisma.$transaction(async (tx) => {
    await exigirCupo(tx, fecha_entrega_solicitada);
    const p = await tx.pedidos.create({
      data: {
        ...campos,
        ...detalle,
        fecha_entrega_solicitada: aFechaBD(fecha_entrega_solicitada),
        consultorio: { connect: { id: consultorio_id } },
        tipo_protesis: { connect: { id: tipo_protesis_id } },
        creado_por: { connect: { id: req.usuario.id } },
        estado: { connect: { clave: 'RECIBIDO' } },
      },
      include: incluirResumen,
    });
    await tx.pedido_historial_estados.create({
      data: {
        pedido: { connect: { id: p.id } },
        estado_nuevo: { connect: { clave: 'RECIBIDO' } },
        usuario: { connect: { id: req.usuario.id } },
      },
    });
    await notificarAdmins(tx, {
      pedido_id: p.id,
      tipo: 'PEDIDO_NUEVO',
      mensaje: `Nuevo pedido ${folio(p.id)} de ${p.consultorio.nombre}: ${p.tipo_protesis.nombre}.`,
      excepto: req.usuario.id,
    });
    await auditar(req, 'PEDIDO_CREADO', { entidad: 'pedidos', entidad_id: p.id }, tx);
    return p;
  });
  res.status(201).json({ pedido: serializar(pedido, req.usuario) });
});

rutasPedidos.get('/:id', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const p = await pedidoVisible(req, id, {
    ...incluirResumen,
    creado_por: { select: { id: true, nombre: true } },
    historial: {
      orderBy: { id: 'asc' },
      include: {
        estado_anterior: { select: { clave: true, nombre: true } },
        estado_nuevo: { select: { clave: true, nombre: true } },
        usuario: { select: { id: true, nombre: true } },
      },
    },
    archivos: {
      where: { activo: true, confirmado_en: { not: null } },
      orderBy: { id: 'asc' },
      select: { id: true, nombre_original: true, tipo_mime: true, tamano_bytes: true, comentario: true, creado_en: true, subido_por_id: true },
    },
  });
  res.json({ pedido: serializar(p, req.usuario) });
});

const noEditable = () => new ErrorApp(409, 'PEDIDO_NO_EDITABLE', 'Solo se puede editar un pedido en estado Recibido.');

// Editar solo en RECIBIDO. El estado se revisa otra vez con la fila bloqueada, para que no
// haya carrera con un cambio de estado simultáneo.
rutasPedidos.patch('/:id', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const datos = validar(esquemaEdicion, req.body);
  const actual = await pedidoVisible(req, id, { tipo_protesis: true, estado: true }); // 404 si es de otro consultorio
  if (actual.estado.clave !== 'RECIBIDO') throw noEditable();

  const cambios = { ...datos };
  // Color y material se revisan contra el tipo que quedará, aunque solo cambie el tipo.
  if ('tipo_protesis_id' in datos || 'color' in datos || 'material' in datos) {
    const tipo = datos.tipo_protesis_id ? await tipoActivo(datos.tipo_protesis_id) : actual.tipo_protesis;
    Object.assign(cambios, detalleSegunTipo(tipo, { color: actual.color, material: actual.material, ...datos }));
  }
  if ('piezas' in datos || 'arcada_total' in datos) {
    Object.assign(cambios, piezasOTotal({ piezas: actual.piezas, arcada_total: actual.arcada_total, ...datos }));
  }
  // La fecha solo se revisa si cambia; los días bloqueados se cuentan desde el ingreso.
  const nuevaFecha = datos.fecha_entrega_solicitada !== deFechaBD(actual.fecha_entrega_solicitada) ? datos.fecha_entrega_solicitada : undefined;
  delete cambios.fecha_entrega_solicitada;
  if (nuevaFecha) {
    exigirFechaValida(nuevaFecha, diaLocal(actual.creado_en));
    cambios.fecha_entrega_solicitada = aFechaBD(nuevaFecha);
  }

  await prisma.$transaction(async (tx) => {
    // Primero la fila del pedido y después el candado del cupo: el mismo orden que un cambio
    // de estado (pedido y luego estados), para no bloquearse entre sí.
    const [fila] = await tx.$queryRaw`SELECT estado_id FROM pedidos WHERE id = ${id} FOR UPDATE`;
    const recibido = await tx.estados_pedido.findUnique({ where: { clave: 'RECIBIDO' } });
    if (fila.estado_id !== recibido.id) throw noEditable();
    if (nuevaFecha) await exigirCupo(tx, nuevaFecha, id);
    await tx.pedidos.update({ where: { id }, data: cambios });
    await auditar(req, 'PEDIDO_EDITADO', { entidad: 'pedidos', entidad_id: id, detalle: { campos: Object.keys(cambios) } }, tx);
  });
  const p = await pedidoVisible(req, id, incluirResumen);
  res.json({ pedido: serializar(p, req.usuario) });
});

rutasPedidos.post('/:id/cancelar', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const { motivo } = validar(esquemaCancelar, req.body);
  await cambiarEstado(req, id, 'CANCELADO', { motivo, alcance: filtroConsultorio(req.usuario) });
  const p = await pedidoVisible(req, id, incluirResumen);
  res.json({ pedido: serializar(p, req.usuario) });
});

rutasPedidos.post('/:id/estado', requiereAdmin, async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const { estado, comentario } = validar(esquemaEstado, req.body);
  await cambiarEstado(req, id, estado, { comentario });
  const p = await pedidoVisible(req, id, incluirResumen);
  res.json({ pedido: serializar(p, req.usuario) });
});

// Precio y costo: solo ADMIN y solo antes de un estado final. Después de entregar, los
// montos ya están en movimientos_financieros y se corrigen allí (anular y crear otro).
rutasPedidos.patch('/:id/precios', requiereAdmin, async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const datos = validar(esquemaPrecios, req.body);
  const r = await prisma.pedidos.updateMany({ where: { id, estado: { es_final: false } }, data: datos });
  if (!r.count) {
    await pedidoVisible(req, id);
    throw new ErrorApp(409, 'PEDIDO_CERRADO', 'El pedido ya está entregado o cancelado; corrige en movimientos financieros.');
  }
  await auditar(req, 'PEDIDO_PRECIOS', { entidad: 'pedidos', entidad_id: id, detalle: datos });
  const p = await pedidoVisible(req, id, incluirResumen);
  res.json({ pedido: serializar(p, req.usuario) });
});

// ---- Archivos. El navegador sube directo a S3 con una URL prefirmada; después confirma.

async function pedidoAbierto(req, id) {
  const p = await pedidoVisible(req, id, { estado: true });
  if (p.estado.es_final) throw new ErrorApp(409, 'PEDIDO_CERRADO', 'El pedido ya está entregado o cancelado.');
  return p;
}

/** Archivos confirmados de la categoría en el pedido (sin contar `excluirId`). */
const confirmadosDe = (db, pedidoId, categoria, excluirId) =>
  db.pedido_archivos.count({
    where: { pedido_id: pedidoId, activo: true, confirmado_en: { not: null }, ...filtroCategoria(categoria), ...(excluirId ? { id: { not: excluirId } } : {}) },
  });

function limiteAlcanzado(categoria) {
  const { maximo, nombre } = LIMITES_ARCHIVOS[categoria];
  const texto = categoria === 'video' ? 'Este pedido ya tiene su video; solo se permite uno.' : `Este pedido ya tiene ${maximo} ${nombre}, el máximo.`;
  return new ErrorApp(409, 'LIMITE_ARCHIVOS', texto);
}

rutasPedidos.post('/:id/archivos', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const datos = validar(
    esquemaArchivo({ maxBytes: config.ARCHIVO_MAX_MB * 1048576, maxVideoBytes: config.VIDEO_MAX_MB * 1048576 }),
    req.body,
  );
  const p = await pedidoAbierto(req, id);
  // Aviso temprano; el límite se hace cumplir al confirmar, que es cuando el archivo cuenta.
  const categoria = categoriaArchivo(datos.tipo_mime);
  if ((await confirmadosDe(prisma, p.id, categoria)) >= LIMITES_ARCHIVOS[categoria].maximo) throw limiteAlcanzado(categoria);
  const extension = datos.nombre.split('.').pop().toLowerCase();
  // La llave no usa el nombre del usuario: evita rutas raras y colisiones.
  const s3_key = `pedidos/${p.id}/${randomUUID()}.${extension}`;
  const url = await urlSubida(s3_key, datos.tipo_mime, datos.tamano_bytes);
  const archivo = await prisma.pedido_archivos.create({
    data: {
      pedido_id: p.id,
      subido_por_id: req.usuario.id,
      nombre_original: datos.nombre,
      s3_key,
      tipo_mime: datos.tipo_mime,
      tamano_bytes: datos.tamano_bytes,
      comentario: datos.comentario,
    },
  });
  res.status(201).json({
    archivo: { id: archivo.id, nombre_original: archivo.nombre_original },
    subida: { url, metodo: 'PUT', cabeceras: { 'Content-Type': datos.tipo_mime }, expira_en_segundos: config.S3_URL_EXPIRES_SECONDS },
  });
});

async function archivoDelPedido(req, pedidoId, archivoId) {
  await pedidoVisible(req, pedidoId);
  const a = await prisma.pedido_archivos.findFirst({ where: { id: archivoId, pedido_id: pedidoId, activo: true } });
  if (!a) throw noEncontrado('El archivo');
  return a;
}

rutasPedidos.post('/:id/archivos/:archivoId/confirmar', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const a = await archivoDelPedido(req, id, idDeRuta(req.params.archivoId, 'El archivo'));
  if (!a.confirmado_en) {
    const tamano = await tamanoObjeto(a.s3_key);
    if (tamano === null) throw new ErrorApp(409, 'ARCHIVO_NO_SUBIDO', 'El archivo todavía no llega al almacenamiento.');
    if (tamano !== a.tamano_bytes) throw new ErrorApp(409, 'ARCHIVO_DISTINTO', 'El archivo subido no coincide con el declarado.');
    // Con la fila del pedido bloqueada, dos confirmaciones simultáneas no rebasan el límite.
    const categoria = categoriaArchivo(a.tipo_mime);
    const cabe = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM pedidos WHERE id = ${id} FOR UPDATE`;
      if ((await confirmadosDe(tx, id, categoria, a.id)) >= LIMITES_ARCHIVOS[categoria].maximo) {
        await tx.pedido_archivos.update({ where: { id: a.id }, data: { activo: false } });
        return false;
      }
      await tx.pedido_archivos.update({ where: { id: a.id }, data: { confirmado_en: new Date() } });
      await auditar(req, 'ARCHIVO_SUBIDO', { entidad: 'pedido_archivos', entidad_id: a.id, detalle: { pedido_id: id } }, tx);
      return true;
    });
    if (!cabe) throw limiteAlcanzado(categoria);
  }
  res.status(204).end();
});

rutasPedidos.get('/:id/archivos/:archivoId/descarga', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const a = await archivoDelPedido(req, id, idDeRuta(req.params.archivoId, 'El archivo'));
  if (!a.confirmado_en) throw noEncontrado('El archivo');
  res.json({ url: await urlDescarga(a.s3_key, a.nombre_original), expira_en_segundos: config.S3_URL_EXPIRES_SECONDS });
});

// Baja lógica: el objeto se queda en S3 y el registro se conserva.
rutasPedidos.delete('/:id/archivos/:archivoId', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  await pedidoAbierto(req, id);
  const a = await archivoDelPedido(req, id, idDeRuta(req.params.archivoId, 'El archivo'));
  if (req.usuario.rol !== 'ADMIN' && a.subido_por_id !== req.usuario.id) {
    throw new ErrorApp(403, 'PROHIBIDO', 'Solo quien subió el archivo o un ADMIN puede quitarlo.');
  }
  await prisma.pedido_archivos.update({ where: { id: a.id }, data: { activo: false } });
  await auditar(req, 'ARCHIVO_QUITADO', { entidad: 'pedido_archivos', entidad_id: a.id, detalle: { pedido_id: id } });
  res.status(204).end();
});

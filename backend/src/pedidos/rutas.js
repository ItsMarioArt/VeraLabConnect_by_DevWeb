import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { filtroConsultorio, requiereAdmin, requiereSesion } from '../auth/middleware.js';
import { prisma } from '../db.js';
import { tamanoObjeto, urlDescarga, urlSubida } from '../lib/almacenamiento.js';
import { auditar } from '../lib/auditoria.js';
import { ErrorApp, idDeRuta, noEncontrado, validar } from '../lib/errores.js';
import { notificarAdmins } from '../notificaciones/servicio.js';
import {
  esquemaAlta,
  esquemaArchivo,
  esquemaCancelar,
  esquemaEdicion,
  esquemaEstado,
  esquemaLista,
  esquemaPrecios,
} from './esquemas.js';
import { cambiarEstado, folio } from './estados.js';

const incluirResumen = {
  estado: { select: { clave: true, nombre: true } },
  tipo_protesis: { select: { id: true, nombre: true } },
  consultorio: { select: { id: true, nombre: true } },
};

/** El costo de producción es interno del laboratorio: el consultorio nunca lo ve. */
function serializar(p, usuario) {
  const { costo_produccion, ...resto } = p;
  return { ...resto, folio: folio(p.id), ...(usuario.rol === 'ADMIN' ? { costo_produccion } : {}) };
}

/** Busca el pedido dentro del alcance del usuario. Si es de otro consultorio, responde 404. */
async function pedidoVisible(req, id, include) {
  const p = await prisma.pedidos.findFirst({ where: { id, ...filtroConsultorio(req.usuario) }, include });
  if (!p) throw noEncontrado('El pedido');
  return p;
}

async function exigirTipoActivo(id) {
  const t = await prisma.tipos_protesis.findUnique({ where: { id } });
  if (!t?.activo) throw new ErrorApp(400, 'VALIDACION', 'El tipo de prótesis no existe o está inactivo.', { tipo_protesis_id: ['No válido.'] });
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

rutasPedidos.post('/', async (req, res) => {
  const datos = validar(esquemaAlta, req.body);
  let consultorio_id = req.usuario.consultorio_id;
  if (req.usuario.rol === 'ADMIN') {
    if (!datos.consultorio_id) throw new ErrorApp(400, 'VALIDACION', 'Indica el consultorio.', { consultorio_id: ['Requerido.'] });
    const c = await prisma.consultorios.findUnique({ where: { id: datos.consultorio_id } });
    if (!c?.activo) throw new ErrorApp(400, 'VALIDACION', 'El consultorio no existe o está dado de baja.', { consultorio_id: ['No válido.'] });
    consultorio_id = c.id;
  }
  await exigirTipoActivo(datos.tipo_protesis_id);
  const { consultorio_id: _ignorado, tipo_protesis_id, ...campos } = datos; // eslint-disable-line no-unused-vars

  const pedido = await prisma.$transaction(async (tx) => {
    const p = await tx.pedidos.create({
      data: {
        ...campos,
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

// Editar solo en RECIBIDO. La condición va en el mismo UPDATE para que no haya carrera
// con un cambio de estado simultáneo.
rutasPedidos.patch('/:id', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const datos = validar(esquemaEdicion, req.body);
  if (datos.tipo_protesis_id) await exigirTipoActivo(datos.tipo_protesis_id);
  const r = await prisma.pedidos.updateMany({
    where: { id, estado: { clave: 'RECIBIDO' }, ...filtroConsultorio(req.usuario) },
    data: datos,
  });
  if (!r.count) {
    await pedidoVisible(req, id); // 404 si no existe o es de otro consultorio
    throw new ErrorApp(409, 'PEDIDO_NO_EDITABLE', 'Solo se puede editar un pedido en estado Recibido.');
  }
  await auditar(req, 'PEDIDO_EDITADO', { entidad: 'pedidos', entidad_id: id, detalle: { campos: Object.keys(datos) } });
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

rutasPedidos.post('/:id/archivos', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El pedido');
  const datos = validar(
    esquemaArchivo({ maxBytes: config.ARCHIVO_MAX_MB * 1048576, maxVideoBytes: config.VIDEO_MAX_MB * 1048576 }),
    req.body,
  );
  const p = await pedidoAbierto(req, id);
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
    await prisma.pedido_archivos.update({ where: { id: a.id }, data: { confirmado_en: new Date() } });
    await auditar(req, 'ARCHIVO_SUBIDO', { entidad: 'pedido_archivos', entidad_id: a.id, detalle: { pedido_id: id } });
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

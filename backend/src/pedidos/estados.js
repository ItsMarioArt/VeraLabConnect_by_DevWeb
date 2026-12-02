import { prisma } from '../db.js';
import { ErrorApp, noEncontrado } from '../lib/errores.js';
import { notificarAdmins, notificarConsultorio } from '../notificaciones/servicio.js';
import { auditar } from '../lib/auditoria.js';

export const ESTADOS = ['RECIBIDO', 'EN_DISENO', 'EN_FABRICACION', 'TERMINADO', 'ENTREGADO', 'CANCELADO'];
export const NOMBRES_ESTADO = {
  RECIBIDO: 'Recibido',
  EN_DISENO: 'En diseño',
  EN_FABRICACION: 'En fabricación',
  TERMINADO: 'Terminado',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

// Avance solo hacia adelante. ENTREGADO solo desde TERMINADO; CANCELADO solo desde RECIBIDO.
const SIGUIENTES = {
  RECIBIDO: ['EN_DISENO', 'EN_FABRICACION', 'TERMINADO', 'CANCELADO'],
  EN_DISENO: ['EN_FABRICACION', 'TERMINADO'],
  EN_FABRICACION: ['TERMINADO'],
  TERMINADO: ['ENTREGADO'],
  ENTREGADO: [],
  CANCELADO: [],
};

export const puedePasar = (de, a) => SIGUIENTES[de]?.includes(a) ?? false;

export const folio = (id) => `VL-${String(id).padStart(5, '0')}`;

/**
 * Cambia el estado de un pedido dentro de una transacción con la fila bloqueada
 * (SELECT ... FOR UPDATE), así dos cambios simultáneos no pueden cruzarse.
 * Al pasar a ENTREGADO crea el INGRESO y el COSTO_PRODUCCION en la misma transacción.
 * `alcance` limita el pedido al consultorio del usuario cuando no es ADMIN.
 */
export async function cambiarEstado(req, pedidoId, nuevo, { comentario, motivo, alcance = {} } = {}) {
  return prisma.$transaction(async (tx) => {
    const [fila] = await tx.$queryRaw`SELECT p.id, e.clave AS estado FROM pedidos p JOIN estados_pedido e ON e.id = p.estado_id WHERE p.id = ${pedidoId} FOR UPDATE`;
    if (!fila) throw noEncontrado('El pedido');
    const pedido = await tx.pedidos.findFirst({ where: { id: pedidoId, ...alcance } });
    if (!pedido) throw noEncontrado('El pedido');

    const actual = fila.estado;
    if (!puedePasar(actual, nuevo)) {
      throw new ErrorApp(409, 'TRANSICION_INVALIDA', `Un pedido ${NOMBRES_ESTADO[actual]} no puede pasar a ${NOMBRES_ESTADO[nuevo]}.`);
    }

    const ahora = new Date();
    const datos = { estado: { connect: { clave: nuevo } } };
    if (nuevo === 'CANCELADO') Object.assign(datos, { cancelado_en: ahora, motivo_cancelacion: motivo });

    if (nuevo === 'ENTREGADO') {
      if (!pedido.precio_venta || !pedido.costo_produccion || pedido.precio_venta.lte(0) || pedido.costo_produccion.lte(0)) {
        throw new ErrorApp(409, 'FALTAN_PRECIOS', 'Asigna precio de venta y costo de producción (mayores que cero) antes de entregar.');
      }
      datos.entregado_en = ahora;
      const [venta, costo] = await Promise.all([
        tx.categorias_movimiento.findFirst({ where: { tipo: 'INGRESO', es_sistema: true } }),
        tx.categorias_movimiento.findFirst({ where: { tipo: 'COSTO_PRODUCCION', es_sistema: true } }),
      ]);
      const comun = { pedido_id: pedido.id, fecha: ahora, registrado_por_id: req.usuario.id };
      // UNIQUE(pedido_id, tipo, vigente) impide un segundo ingreso o costo vigente del mismo pedido.
      await tx.movimientos_financieros.create({
        data: { ...comun, tipo: 'INGRESO', categoria_id: venta.id, monto: pedido.precio_venta, concepto: `Venta del pedido ${folio(pedido.id)}` },
      });
      await tx.movimientos_financieros.create({
        data: { ...comun, tipo: 'COSTO_PRODUCCION', categoria_id: costo.id, monto: pedido.costo_produccion, concepto: `Costo del pedido ${folio(pedido.id)}` },
      });
    }

    await tx.pedidos.update({ where: { id: pedido.id }, data: datos });
    await tx.pedido_historial_estados.create({
      data: {
        pedido: { connect: { id: pedido.id } },
        estado_anterior: { connect: { clave: actual } },
        estado_nuevo: { connect: { clave: nuevo } },
        usuario: { connect: { id: req.usuario.id } },
        comentario: comentario ?? motivo ?? null,
      },
    });
    await notificarConsultorio(tx, pedido.consultorio_id, {
      pedido_id: pedido.id,
      tipo: 'CAMBIO_ESTADO',
      mensaje: `El pedido ${folio(pedido.id)} (${pedido.paciente}) pasó a ${NOMBRES_ESTADO[nuevo]}.`,
      excepto: req.usuario.id,
    });
    // Si cancela el propio consultorio, el laboratorio debe enterarse (y del motivo).
    if (nuevo === 'CANCELADO' && req.usuario.rol === 'CONSULTORIO') {
      await notificarAdmins(tx, {
        pedido_id: pedido.id,
        tipo: 'PEDIDO_CANCELADO',
        mensaje: `El consultorio canceló el pedido ${folio(pedido.id)} (${pedido.paciente}). Motivo: ${motivo}`,
      });
    }
    await auditar(req, 'PEDIDO_CAMBIO_ESTADO', { entidad: 'pedidos', entidad_id: pedido.id, detalle: { de: actual, a: nuevo } }, tx);
    return { de: actual, a: nuevo };
  });
}

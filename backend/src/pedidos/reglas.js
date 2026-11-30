// Reglas del pedido que dependen de datos guardados: el tipo de prótesis (color y material)
// y la agenda de entregas (días hábiles y cupo por día).
import { config } from '../config.js';
import { prisma } from '../db.js';
import { ErrorApp } from '../lib/errores.js';
import { esFinDeSemana, feriadoEn, primeraFechaEntrega, sumarDias } from '../lib/fechas.js';

const errorDeCampos = (detalles) => new ErrorApp(400, 'VALIDACION', Object.values(detalles)[0][0], detalles);
const fechaLarga = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
const textoFecha = (fecha) => fechaLarga.format(new Date(`${fecha}T12:00:00Z`));

/** "AAAA-MM-DD" como valor de una columna DATE. */
export const aFechaBD = (fecha) => new Date(`${fecha}T00:00:00Z`);
export const deFechaBD = (d) => d?.toISOString().slice(0, 10) ?? null;

export const materialesDe = (tipo) => (Array.isArray(tipo.materiales) ? tipo.materiales : []);

/**
 * Color y material como los admite el tipo: si el tipo lleva color, es obligatorio; si tiene
 * lista de materiales, se elige uno de ella. Si no los usa, quedan vacíos.
 */
export function detalleSegunTipo(tipo, { color, material }) {
  const errores = {};
  const lista = materialesDe(tipo);
  if (tipo.requiere_color && !color) errores.color = ['Elige el color para este tipo de trabajo.'];
  if (lista.length && !material) errores.material = ['Elige el material.'];
  else if (lista.length && !lista.includes(material)) errores.material = ['Ese material no se ofrece para este tipo de trabajo.'];
  if (Object.keys(errores).length) throw errorDeCampos(errores);
  return { color: tipo.requiere_color ? color : null, material: lista.length ? material : null };
}

/**
 * O se eligen dientes o es prótesis total (con su arcada); nunca ninguno de los dos.
 * Si llegan ambos, gana la prótesis total y las piezas quedan vacías.
 */
export function piezasOTotal({ piezas, arcada_total }) {
  if (arcada_total) return { piezas: null, arcada_total };
  if (!piezas) throw errorDeCampos({ piezas: ['Elige los dientes del trabajo o marca prótesis total.'] });
  return { piezas, arcada_total: null };
}

/** Entrega solo en día hábil y después de los tres días hábiles que siguen al ingreso. */
export function exigirFechaValida(fecha, diaIngreso) {
  const campo = 'fecha_entrega_solicitada';
  if (esFinDeSemana(fecha)) throw errorDeCampos({ [campo]: ['No hay entregas en sábado ni domingo.'] });
  const feriado = feriadoEn(fecha);
  if (feriado) throw errorDeCampos({ [campo]: [`El ${textoFecha(fecha)} es feriado (${feriado}); no hay entregas.`] });
  const minima = primeraFechaEntrega(diaIngreso);
  if (fecha < minima) throw errorDeCampos({ [campo]: [`La primera fecha de entrega posible es el ${textoFecha(minima)}.`] });
}

const vigentesDelDia = (excluirId) => ({
  estado: { clave: { not: 'CANCELADO' } },
  ...(excluirId ? { id: { not: excluirId } } : {}),
});

/**
 * Exige lugar en el cupo del día. Va dentro de la transacción que guarda la fecha.
 * Para que dos pedidos simultáneos no rebasen el cupo, todos los que reservan fecha (alta y
 * cambio de fecha) toman primero el mismo candado: la fila RECIBIDO de estados_pedido, que
 * siempre existe. Con 20 entregas al día, esperar ese candado no se nota.
 */
export async function exigirCupo(tx, fecha, excluirId) {
  await tx.$queryRaw`SELECT id FROM estados_pedido WHERE clave = 'RECIBIDO' FOR UPDATE`;
  const ocupados = await tx.pedidos.count({ where: { fecha_entrega_solicitada: aFechaBD(fecha), ...vigentesDelDia(excluirId) } });
  if (ocupados >= config.ENTREGAS_POR_DIA) {
    throw errorDeCampos({ fecha_entrega_solicitada: [`El ${textoFecha(fecha)} ya está lleno (${config.ENTREGAS_POR_DIA} entregas). Elige otra fecha.`] });
  }
}

/** Días del rango que ya no tienen cupo. Solo dice cuáles; no cuántos pedidos ni de quién. */
export async function diasLlenos(desde, hasta, excluirId) {
  const filas = await prisma.pedidos.groupBy({
    by: ['fecha_entrega_solicitada'],
    where: { fecha_entrega_solicitada: { gte: aFechaBD(desde), lte: aFechaBD(hasta) }, ...vigentesDelDia(excluirId) },
    _count: { _all: true },
  });
  return filas.filter((f) => f._count._all >= config.ENTREGAS_POR_DIA).map((f) => deFechaBD(f.fecha_entrega_solicitada)).sort();
}

/** Feriados oficiales del rango, con su nombre. */
export function feriadosEntre(desde, hasta) {
  const lista = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) {
    const nombre = feriadoEn(d);
    if (nombre) lista.push({ fecha: d, nombre });
  }
  return lista;
}

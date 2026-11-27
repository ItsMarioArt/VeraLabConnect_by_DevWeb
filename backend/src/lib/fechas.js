// La BD guarda instantes en UTC; el negocio razona en días de America/Mexico_City.
export const ZONA = 'America/Mexico_City';

const formatoOffset = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, timeZoneName: 'longOffset' });
const formatoDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Desfase de la zona en un instante, como "-06:00". */
export function offsetEn(instante = new Date()) {
  const nombre = formatoOffset.formatToParts(instante).find((p) => p.type === 'timeZoneName').value; // "GMT-06:00"
  return nombre === 'GMT' ? '+00:00' : nombre.slice(3);
}

/** Instante UTC en que empieza el día "AAAA-MM-DD" en la zona del negocio. */
export function inicioDelDia(fecha) {
  const aprox = new Date(`${fecha}T12:00:00Z`);
  return new Date(`${fecha}T00:00:00${offsetEn(aprox)}`);
}

/** Instante UTC en que empieza el día siguiente (límite superior exclusivo). */
export function finDelDia(fecha) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return inicioDelDia(d.toISOString().slice(0, 10));
}

/** Fecha "AAAA-MM-DD" de un instante en la zona del negocio. */
export const diaLocal = (instante = new Date()) => formatoDia.format(instante);

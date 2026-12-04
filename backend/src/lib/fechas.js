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

// ---- Días hábiles sobre fechas "AAAA-MM-DD": lunes a viernes que no son feriado oficial.
const mediodia = (fecha) => new Date(`${fecha}T12:00:00Z`);
const dosDigitos = (n) => String(n).padStart(2, '0');

/** n-ésimo lunes del mes (n = 1 es el primero). */
function lunesDelMes(anio, mes, n) {
  const primero = new Date(Date.UTC(anio, mes - 1, 1, 12)).getUTCDay();
  const dia = 1 + ((8 - primero) % 7) + 7 * (n - 1);
  return `${anio}-${dosDigitos(mes)}-${dosDigitos(dia)}`;
}

/**
 * Días de descanso obligatorio de la Ley Federal del Trabajo (art. 74). No incluye el día de
 * elecciones, que fija cada ley electoral, ni los tradicionales que no son oficiales.
 */
export function feriadosDelAnio(anio) {
  const lista = [
    [`${anio}-01-01`, 'Año Nuevo'],
    [lunesDelMes(anio, 2, 1), 'Día de la Constitución'],
    [lunesDelMes(anio, 3, 3), 'Natalicio de Benito Juárez'],
    [`${anio}-05-01`, 'Día del Trabajo'],
    [`${anio}-09-16`, 'Día de la Independencia'],
    [lunesDelMes(anio, 11, 3), 'Día de la Revolución'],
    [`${anio}-12-25`, 'Navidad'],
  ];
  // Cada seis años, con el cambio de gobierno federal (2024, 2030, 2036…).
  if (anio >= 2024 && (anio - 2024) % 6 === 0) lista.push([`${anio}-10-01`, 'Transmisión del Poder Ejecutivo Federal']);
  return new Map(lista);
}

const cacheFeriados = new Map();
/** Nombre del feriado oficial de esa fecha, o null. */
export function feriadoEn(fecha) {
  const anio = Number(fecha.slice(0, 4));
  if (!cacheFeriados.has(anio)) cacheFeriados.set(anio, feriadosDelAnio(anio));
  return cacheFeriados.get(anio).get(fecha) ?? null;
}

export const esFinDeSemana = (fecha) => [0, 6].includes(mediodia(fecha).getUTCDay());
export const esDiaHabil = (fecha) => !esFinDeSemana(fecha) && !feriadoEn(fecha);

export function sumarDias(fecha, n) {
  const d = mediodia(fecha);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Fecha que queda `n` días hábiles después de `fecha` (sin contar `fecha`). */
export function sumarDiasHabiles(fecha, n) {
  let actual = fecha;
  for (let contados = 0; contados < n; ) {
    actual = sumarDias(actual, 1);
    if (esDiaHabil(actual)) contados++;
  }
  return actual;
}

// Tras el ingreso del pedido quedan bloqueados tres días hábiles: si entra el lunes,
// martes a jueves no se pueden elegir y la primera entrega posible es el viernes.
export const DIAS_HABILES_BLOQUEADOS = 3;
export const primeraFechaEntrega = (diaIngreso) => sumarDiasHabiles(diaIngreso, DIAS_HABILES_BLOQUEADOS + 1);

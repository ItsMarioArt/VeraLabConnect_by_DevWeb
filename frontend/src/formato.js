// La API entrega instantes en UTC; aquí todo se muestra en la hora de la Ciudad de México.
const ZONA = 'America/Mexico_City';

const fmtFecha = new Intl.DateTimeFormat('es-MX', { timeZone: ZONA, day: 'numeric', month: 'short', year: 'numeric' });
const fmtFechaHora = new Intl.DateTimeFormat('es-MX', { timeZone: ZONA, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDinero = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });

export const fecha = (iso) => (iso ? fmtFecha.format(new Date(iso)) : '—');
export const fechaHora = (iso) => (iso ? fmtFechaHora.format(new Date(iso)) : '—');

/** Fechas sin hora (DATE) llegan como medianoche UTC: se muestran tal cual, sin cambiar de día. */
export const fechaSolo = (iso) =>
  iso ? new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)) : '—';

/** Los montos llegan como texto ("1250.50"); solo se convierten a número para mostrarlos. */
export const dinero = (texto) => (texto === null || texto === undefined ? '—' : fmtDinero.format(Number(texto)));

export const hoy = () => fmtDia.format(new Date());
export const inicioDeMes = () => `${hoy().slice(0, 7)}-01`;

export function tamano(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

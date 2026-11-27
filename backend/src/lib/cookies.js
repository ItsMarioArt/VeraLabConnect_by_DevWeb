/** Lee el encabezado Cookie sin dependencias. Devuelve { nombre: valor }. */
export function leerCookies(encabezado = '') {
  const cookies = {};
  for (const parte of encabezado.split(';')) {
    const i = parte.indexOf('=');
    if (i < 1) continue;
    const nombre = parte.slice(0, i).trim();
    if (!(nombre in cookies)) {
      try {
        cookies[nombre] = decodeURIComponent(parte.slice(i + 1).trim());
      } catch {
        // Valor mal codificado: se ignora.
      }
    }
  }
  return cookies;
}

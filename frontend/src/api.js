/** Error de la API con el código y los detalles por campo que manda el backend. */
export class ErrorApi extends Error {
  constructor(estado, cuerpo) {
    super(cuerpo?.error?.mensaje ?? 'No se pudo conectar con el servidor.');
    this.estado = estado;
    this.codigo = cuerpo?.error?.codigo ?? 'RED';
    this.detalles = cuerpo?.error?.detalles;
  }
}

/** fetch a /api con cookie de sesión. Devuelve el JSON o null si no hay cuerpo. */
export async function api(ruta, { metodo = 'GET', cuerpo, consulta } = {}) {
  const url = new URL(`/api${ruta}`, window.location.origin);
  for (const [k, v] of Object.entries(consulta ?? {})) if (v !== undefined && v !== '' && v !== null) url.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(url, {
      method: metodo,
      credentials: 'same-origin',
      headers: cuerpo !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    });
  } catch {
    throw new ErrorApi(0);
  }
  const datos = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ErrorApi(res.status, datos);
  return datos;
}

export const POLLING_MS = 15_000;

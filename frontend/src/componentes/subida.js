import { api, ErrorApi } from '../api.js';

// El tipo se decide por la extensión: los navegadores suelen mandar vacío el de un .stl.
// Tipos y límites deben coincidir con el servidor (backend/src/pedidos/esquemas.js,
// ARCHIVO_MAX_MB y VIDEO_MAX_MB); el servidor vuelve a validarlos.
export const TIPOS = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  stl: 'model/stl',
  obj: 'model/obj',
  ply: 'application/octet-stream',
  dcm: 'application/octet-stream',
  zip: 'application/zip',
};
export const MAX_MB = 25;
export const MAX_VIDEO_MB = 200;
export const MAX_COMENTARIO = 500;
export const ACEPTA = Object.keys(TIPOS).map((e) => `.${e}`).join(',');
export const FORMATOS =
  'Hasta 5 fotos (JPG, PNG, WEBP), 1 video (MP4, MOV, WEBM) y 3 archivos más, como radiografías o escaneos (PDF, DCM, STL, PLY, OBJ o ZIP)';

const extension = (nombre) => (nombre.includes('.') ? nombre.split('.').pop().toLowerCase() : '');
export const tipoDe = (archivo) => TIPOS[extension(archivo.name)] ?? null;
export const esImagen = (tipo) => Boolean(tipo?.startsWith('image/'));
export const esVideo = (tipo) => Boolean(tipo?.startsWith('video/'));

// Por pedido, contando los que ya tiene: 5 imágenes, 1 video y 3 de lo demás (radiografías,
// escaneos, PDF, comprimidos). El servidor hace cumplir los mismos límites.
export const LIMITES = { imagen: 5, video: 1, documento: 3 };
export const categoriaDe = (tipo) => (esImagen(tipo) ? 'imagen' : esVideo(tipo) ? 'video' : 'documento');
const textoLimite = { imagen: 'ya hay 5 imágenes, el máximo', video: 'solo se permite un video por pedido', documento: 'ya hay 3 archivos de este tipo, el máximo' };

/**
 * Separa los archivos que caben de los que rebasan el límite de su categoría, considerando
 * `ocupados` (tipos MIME de los que el pedido ya tiene o ya están elegidos).
 */
export function repartirPorLimite(archivos, ocupados) {
  const cuenta = { imagen: 0, video: 0, documento: 0 };
  for (const tipo of ocupados) cuenta[categoriaDe(tipo)]++;
  const caben = [];
  const sobran = [];
  for (const archivo of archivos) {
    const categoria = categoriaDe(tipoDe(archivo));
    if (cuenta[categoria] >= LIMITES[categoria]) sobran.push({ archivo, motivo: textoLimite[categoria] });
    else {
      cuenta[categoria]++;
      caben.push(archivo);
    }
  }
  return { caben, sobran };
}

/** Por qué no se puede subir un archivo, o null si se puede. */
export function motivoRechazo(archivo) {
  const tipo = tipoDe(archivo);
  if (!tipo) return extension(archivo.name) ? `no se aceptan archivos .${extension(archivo.name)}` : 'no tiene extensión';
  if (archivo.size === 0) return 'está vacío';
  const max = esVideo(tipo) ? MAX_VIDEO_MB : MAX_MB;
  if (archivo.size > max * 1048576) return `pesa más de ${max} MB`;
  return null;
}

/** Sube un archivo directo a S3 con la URL prefirmada que da el servidor y luego lo confirma. */
export async function subir(pedidoId, archivo, comentario, alAvanzar) {
  const motivo = motivoRechazo(archivo);
  if (motivo) throw new ErrorApi(400, { error: { mensaje: `${archivo.name} ${motivo}.` } });

  const tipo_mime = tipoDe(archivo);
  const { archivo: registro, subida } = await api(`/pedidos/${pedidoId}/archivos`, {
    metodo: 'POST',
    cuerpo: { nombre: archivo.name, tipo_mime, tamano_bytes: archivo.size, comentario: comentario?.trim() || null },
  });
  await new Promise((resolver, rechazar) => {
    const xhr = new XMLHttpRequest(); // XHR y no fetch: así hay progreso de subida
    xhr.open(subida.metodo, subida.url);
    for (const [k, v] of Object.entries(subida.cabeceras)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && alAvanzar?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () =>
      xhr.status < 300
        ? resolver()
        : rechazar(new ErrorApi(xhr.status, { error: { mensaje: 'El almacenamiento rechazó el archivo. Inténtalo de nuevo.' } }));
    xhr.onerror = () => rechazar(new ErrorApi(0));
    xhr.send(archivo);
  });
  await api(`/pedidos/${pedidoId}/archivos/${registro.id}/confirmar`, { metodo: 'POST' });
}

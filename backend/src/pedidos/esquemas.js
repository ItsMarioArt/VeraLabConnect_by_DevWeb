import { z } from 'zod';
import { monto } from '../lib/dinero.js';
import { ESTADOS } from './estados.js';

const texto = (max) => z.string().trim().max(max).nullish().transform((v) => v || null);

// Dientes permanentes en numeración FDI: cuadrante (1 a 4) y posición (1 a 8).
export const DIENTES = [1, 2, 3, 4].flatMap((c) => [1, 2, 3, 4, 5, 6, 7, 8].map((p) => c * 10 + p));
// Guía VITA clásica completa: 16 tonos.
export const COLORES = ['A1', 'A2', 'A3', 'A3.5', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D2', 'D3', 'D4'];
export const ARCADAS = ['SUPERIOR', 'INFERIOR', 'AMBAS'];

// Se guardan como texto "11, 21" (de menor a mayor y sin repetir) en pedidos.piezas.
const piezas = z
  .array(z.number().int().refine((n) => DIENTES.includes(n), 'Usa la numeración FDI: 11 a 18, 21 a 28, 31 a 38 o 41 a 48.'))
  .max(32)
  .nullish()
  .transform((v) => (v?.length ? [...new Set(v)].sort((a, b) => a - b).join(', ') : null));

/** pedidos.piezas ("11, 21") como arreglo de números. */
export const piezasDeTexto = (t) => (t ? t.split(',').map((x) => Number(x.trim())).filter((n) => DIENTES.includes(n)) : []);

const campos = {
  tipo_protesis_id: z.number().int().positive(),
  paciente: z.string().trim().min(2).max(150),
  piezas,
  // Prótesis total: arcada en lugar de piezas (reglas.js decide cuál de los dos queda).
  arcada_total: z.enum(ARCADAS, 'Elige superior, inferior o ambas.').nullish(),
  // Color y material se validan contra el tipo de prótesis (reglas.js).
  color: z.enum(COLORES, 'Elige un color de la guía.').nullish(),
  material: texto(100),
  indicaciones: texto(5000),
  // Queda como "AAAA-MM-DD"; las reglas de días hábiles y cupo están en reglas.js.
  fecha_entrega_solicitada: z.iso.date('Elige la fecha de entrega.'),
};

export const esquemaAlta = z.object({ ...campos, consultorio_id: z.number().int().positive().optional() });
export const esquemaEdicion = z.object(campos).partial();

export const esquemaAgenda = z
  .object({ desde: z.iso.date(), hasta: z.iso.date(), pedido_id: z.coerce.number().int().positive().optional() })
  .refine((d) => d.desde <= d.hasta, 'El rango de fechas está invertido.')
  .refine((d) => (new Date(d.hasta) - new Date(d.desde)) / 86400000 <= 62, 'Pide como máximo 62 días.');

export const esquemaPrecios = z
  .object({ precio_venta: monto.nullable(), costo_produccion: monto.nullable() })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Envía precio_venta o costo_produccion.');

export const esquemaEstado = z.object({
  estado: z.enum(ESTADOS.filter((e) => e !== 'CANCELADO')),
  comentario: texto(500),
});

export const esquemaCancelar = z.object({ motivo: z.string().trim().min(3).max(255) });

export const esquemaLista = z.object({
  estado: z.enum(ESTADOS).optional(),
  consultorio_id: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(100).optional(),
  pagina: z.coerce.number().int().positive().default(1),
  por_pagina: z.coerce.number().int().min(1).max(100).default(20),
});

// Formatos habituales de un laboratorio dental: escaneos 3D, imágenes, video de referencia,
// PDF y comprimidos.
export const TIPOS_PERMITIDOS = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'model/stl': ['stl'],
  'application/sla': ['stl'],
  'application/octet-stream': ['stl', 'ply', 'obj', 'dcm'],
  'model/obj': ['obj'],
  'application/zip': ['zip'],
  'application/x-zip-compressed': ['zip'],
  'video/mp4': ['mp4'],
  'video/quicktime': ['mov'],
  'video/webm': ['webm'],
};

export const esVideo = (tipo_mime) => tipo_mime.startsWith('video/');
const mb = (bytes) => Math.round(bytes / 1048576);

// Archivos por pedido, contando los que se agreguen después: 5 imágenes, 1 video y 3 de lo
// demás (radiografías en DICOM o PDF, escaneos STL, la orden firmada, comprimidos).
export const LIMITES_ARCHIVOS = {
  imagen: { maximo: 5, nombre: 'imágenes' },
  video: { maximo: 1, nombre: 'video' },
  documento: { maximo: 3, nombre: 'archivos que no son imagen ni video' },
};
export const categoriaArchivo = (tipo_mime) => (tipo_mime.startsWith('image/') ? 'imagen' : esVideo(tipo_mime) ? 'video' : 'documento');

/** Filtro de Prisma para los archivos de una categoría. */
export function filtroCategoria(categoria) {
  if (categoria === 'imagen') return { tipo_mime: { startsWith: 'image/' } };
  if (categoria === 'video') return { tipo_mime: { startsWith: 'video/' } };
  return { NOT: [{ tipo_mime: { startsWith: 'image/' } }, { tipo_mime: { startsWith: 'video/' } }] };
}

export const esquemaArchivo = ({ maxBytes, maxVideoBytes }) =>
  z
    .object({
      nombre: z.string().trim().min(1).max(255).regex(/^[^\/:*?"<>|\x00-\x1f]+$/, 'Nombre de archivo no válido.'),
      tipo_mime: z.string().trim().toLowerCase().max(100),
      tamano_bytes: z.number().int().positive(),
      // Qué muestra el archivo o qué revisar en él. Vacío se guarda como null.
      comentario: z
        .string()
        .trim()
        .max(500, 'El comentario admite 500 caracteres como máximo.')
        .nullish()
        .transform((v) => v || null),
    })
    .refine((d) => TIPOS_PERMITIDOS[d.tipo_mime]?.includes(d.nombre.split('.').pop().toLowerCase()), {
      message: 'Tipo de archivo no permitido. Usa PDF, imagen, video (MP4, MOV o WEBM), STL, PLY, OBJ, DCM o ZIP.',
      path: ['tipo_mime'],
    })
    .superRefine((d, ctx) => {
      const max = esVideo(d.tipo_mime) ? maxVideoBytes : maxBytes;
      if (d.tamano_bytes > max) {
        ctx.addIssue({
          code: 'custom',
          path: ['tamano_bytes'],
          message: `${esVideo(d.tipo_mime) ? 'El video' : 'El archivo'} supera el máximo de ${mb(max)} MB.`,
        });
      }
    });

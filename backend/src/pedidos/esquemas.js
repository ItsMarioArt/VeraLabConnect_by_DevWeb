import { z } from 'zod';
import { monto } from '../lib/dinero.js';
import { ESTADOS } from './estados.js';

const texto = (max) => z.string().trim().max(max).nullish().transform((v) => v || null);
const fecha = z.iso.date().nullish().transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));

const campos = {
  tipo_protesis_id: z.number().int().positive(),
  paciente: z.string().trim().min(2).max(150),
  piezas: texto(100),
  color: texto(50),
  material: texto(100),
  indicaciones: texto(5000),
  fecha_entrega_solicitada: fecha,
};

export const esquemaAlta = z.object({ ...campos, consultorio_id: z.number().int().positive().optional() });
export const esquemaEdicion = z.object(campos).partial();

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

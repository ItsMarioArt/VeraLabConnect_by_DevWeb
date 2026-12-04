import { z } from 'zod';
import { logger } from '../logger.js';

export class ErrorApp extends Error {
  constructor(estado, codigo, mensaje, detalles) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export const noAutenticado = () => new ErrorApp(401, 'NO_AUTENTICADO', 'Inicia sesión para continuar.');
export const prohibido = () => new ErrorApp(403, 'PROHIBIDO', 'No tienes permiso para esta acción.');
// También se usa cuando el recurso existe pero es de otro consultorio: así no se revela.
export const noEncontrado = (que = 'El recurso') => new ErrorApp(404, 'NO_ENCONTRADO', `${que} no existe.`);
export const conflicto = (mensaje, codigo = 'CONFLICTO') => new ErrorApp(409, codigo, mensaje);

/** Valida con Zod y devuelve los datos limpios, o lanza un 400 con el detalle por campo. */
export function validar(esquema, datos) {
  const r = esquema.safeParse(datos);
  if (r.success) return r.data;
  throw new ErrorApp(400, 'VALIDACION', 'Revisa los datos enviados.', z.flattenError(r.error).fieldErrors);
}

const esquemaId = z.coerce.number().int().positive().max(2_147_483_647);
/** Convierte el :id de la ruta en número; si no es válido, responde 404. */
export function idDeRuta(valor, que) {
  const r = esquemaId.safeParse(valor);
  if (!r.success) throw noEncontrado(que);
  return r.data;
}

export function rutaNoEncontrada(req, res) {
  res.status(404).json({ error: { codigo: 'NO_ENCONTRADO', mensaje: 'Ruta no encontrada.' } });
}

// eslint-disable-next-line no-unused-vars
export function manejadorErrores(err, req, res, next) {
  if (err instanceof ErrorApp) {
    return res.status(err.estado).json({ error: { codigo: err.codigo, mensaje: err.message, detalles: err.detalles } });
  }
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
    return res.status(400).json({ error: { codigo: 'CUERPO_INVALIDO', mensaje: 'El cuerpo de la solicitud no es válido.' } });
  }
  // Errores conocidos de Prisma: valor único repetido y registro inexistente.
  if (err?.code === 'P2002') {
    return res.status(409).json({ error: { codigo: 'DUPLICADO', mensaje: 'Ya existe un registro con esos datos.' } });
  }
  if (err?.code === 'P2025') {
    return res.status(404).json({ error: { codigo: 'NO_ENCONTRADO', mensaje: 'El recurso no existe.' } });
  }
  logger.error({ err, metodo: req.method, ruta: req.originalUrl }, 'Error no controlado');
  res.status(500).json({ error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error. Intenta de nuevo.' } });
}

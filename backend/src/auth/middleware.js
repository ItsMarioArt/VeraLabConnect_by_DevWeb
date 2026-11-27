import { config } from '../config.js';
import { ErrorApp, noAutenticado, prohibido } from '../lib/errores.js';
import { leerCookies } from '../lib/cookies.js';
import { buscarSesion, COOKIE_SESION } from './sesiones.js';

/** Carga req.usuario y req.sesion si la cookie trae una sesión válida. */
export async function cargarSesion(req, res, next) {
  const token = leerCookies(req.get('cookie'))[COOKIE_SESION];
  const encontrada = token ? await buscarSesion(token) : null;
  if (encontrada) {
    req.sesion = encontrada.sesion;
    req.usuario = encontrada.usuario;
  }
  next();
}

/**
 * Exige sesión. Con contraseña temporal pendiente solo se permiten las rutas que
 * pasen { permitirCambioPendiente: true } (ver sesión, cambiar contraseña, salir).
 */
export const requiereSesion = ({ permitirCambioPendiente = false } = {}) =>
  function (req, res, next) {
    if (!req.usuario) throw noAutenticado();
    if (req.usuario.debe_cambiar_contrasena && !permitirCambioPendiente) {
      throw new ErrorApp(403, 'CAMBIO_CONTRASENA_REQUERIDO', 'Debes cambiar tu contraseña temporal.');
    }
    next();
  };

export const requiereAdmin = [
  requiereSesion(),
  function (req, res, next) {
    if (req.usuario.rol !== 'ADMIN') throw prohibido();
    next();
  },
];

// SameSite=Strict ya bloquea casi todo CSRF; esto es una segunda barrera: cualquier
// petición que cambia datos debe venir del origen del frontend.
const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);
export function verificarOrigen(req, res, next) {
  if (METODOS_SEGUROS.has(req.method)) return next();
  if (req.get('origin') !== config.APP_ORIGIN) throw new ErrorApp(403, 'ORIGEN_INVALIDO', 'Origen no permitido.');
  next();
}

/** Filtro de Prisma que limita una consulta al consultorio del usuario si no es ADMIN. */
export const filtroConsultorio = (usuario) =>
  usuario.rol === 'ADMIN' ? {} : { consultorio_id: usuario.consultorio_id };

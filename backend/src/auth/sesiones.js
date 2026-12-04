import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { prisma } from '../db.js';

export const COOKIE_SESION = 'vl_sesion';
const MIN = 60_000;
// ultimo_uso se actualiza como mucho una vez por minuto: el polling de 15 s no escribe en cada petición.
const REFRESCO_MS = MIN;

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export const opcionesCookie = () => ({
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
  maxAge: config.SESION_MAX_HORAS * 60 * MIN,
});

export async function crearSesion(usuario_id, req, db = prisma) {
  const token = randomBytes(32).toString('base64url');
  const ahora = new Date();
  await db.sesiones.create({
    data: {
      usuario_id,
      token_hash: hashToken(token),
      ultimo_uso: ahora,
      expira_en: new Date(ahora.getTime() + config.SESION_MAX_HORAS * 60 * MIN),
      ip: req.ip?.slice(0, 45) ?? null,
      user_agent: req.get('user-agent')?.slice(0, 255) ?? null,
    },
  });
  return token;
}

/** Devuelve { sesion, usuario } si el token es válido y está vigente; si no, null. */
export async function buscarSesion(token) {
  if (!token || token.length > 100) return null;
  const sesion = await prisma.sesiones.findUnique({
    where: { token_hash: hashToken(token) },
    include: { usuario: { include: { consultorio: true } } },
  });
  if (!sesion || sesion.revocada_en) return null;

  const ahora = Date.now();
  const inactiva = ahora - sesion.ultimo_uso.getTime() > config.SESION_INACTIVIDAD_MIN * MIN;
  const u = sesion.usuario;
  // Un usuario dado de baja, o de un consultorio dado de baja, pierde la sesión al instante.
  const sinAcceso = !u.activo || (u.consultorio && !u.consultorio.activo);
  if (sesion.expira_en.getTime() <= ahora || inactiva || sinAcceso) {
    await prisma.sesiones.updateMany({ where: { id: sesion.id, revocada_en: null }, data: { revocada_en: new Date() } });
    return null;
  }
  if (ahora - sesion.ultimo_uso.getTime() > REFRESCO_MS) {
    await prisma.sesiones.update({ where: { id: sesion.id }, data: { ultimo_uso: new Date() } });
  }
  return { sesion, usuario: u };
}

export const revocarSesion = (id, db = prisma) =>
  db.sesiones.updateMany({ where: { id, revocada_en: null }, data: { revocada_en: new Date() } });

/** Cierra todas las sesiones del usuario, salvo la indicada (opcional). */
export const revocarSesionesDeUsuario = (usuario_id, exceptoId, db = prisma) =>
  db.sesiones.updateMany({
    where: { usuario_id, revocada_en: null, ...(exceptoId ? { id: { not: exceptoId } } : {}) },
    data: { revocada_en: new Date() },
  });

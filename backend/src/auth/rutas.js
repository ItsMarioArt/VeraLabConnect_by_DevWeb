import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../db.js';
import { auditar } from '../lib/auditoria.js';
import { HASH_SEÑUELO, hashContrasena, verificarContrasena } from '../lib/contrasenas.js';
import { ErrorApp, validar } from '../lib/errores.js';
import { usuarioPublico } from '../lib/serializar.js';
import { esquemaCambio, esquemaLogin } from './esquemas.js';
import { requiereSesion } from './middleware.js';
import {
  COOKIE_SESION,
  crearSesion,
  opcionesCookie,
  revocarSesion,
  revocarSesionesDeUsuario,
} from './sesiones.js';

export const INTENTOS_MAXIMOS = 3;
export const MINUTOS_BLOQUEO = 15;

// Un solo mensaje para correo inexistente, contraseña incorrecta, cuenta bloqueada o dada de baja.
const fallo = () =>
  new ErrorApp(401, 'CREDENCIALES_INVALIDAS', 'No se pudo iniciar sesión. Revisa tus datos o inténtalo de nuevo más tarde.');

export function rutasAuth({ limiteLoginPorIp }) {
  const r = Router();

  const limiteLogin = rateLimit({
    windowMs: MINUTOS_BLOQUEO * 60_000,
    limit: limiteLoginPorIp,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) =>
      res.status(429).json({ error: { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos. Espera unos minutos.' } }),
  });

  r.post('/login', limiteLogin, async (req, res) => {
    const { email, contrasena } = validar(esquemaLogin, req.body);
    const u = await prisma.usuarios.findUnique({ where: { email }, include: { consultorio: true } });
    const ahora = new Date();

    const activo = u && u.activo && (!u.consultorio || u.consultorio.activo);
    const bloqueado = u?.bloqueado_hasta && u.bloqueado_hasta > ahora;
    if (!activo || bloqueado) {
      await verificarContrasena(HASH_SEÑUELO, contrasena); // mismo tiempo de respuesta
      await auditar(req, 'LOGIN_FALLIDO', {
        usuario_id: u?.id,
        detalle: { motivo: !u ? 'correo_desconocido' : bloqueado ? 'cuenta_bloqueada' : 'cuenta_inactiva' },
      });
      throw fallo();
    }

    if (!(await verificarContrasena(u.password_hash, contrasena))) {
      // El incremento es atómico en MySQL, así que dos intentos simultáneos cuentan los dos.
      const { intentos_fallidos } = await prisma.usuarios.update({
        where: { id: u.id },
        data: { intentos_fallidos: { increment: 1 } },
        select: { intentos_fallidos: true },
      });
      if (intentos_fallidos >= INTENTOS_MAXIMOS) {
        await prisma.usuarios.update({
          where: { id: u.id },
          data: { intentos_fallidos: 0, bloqueado_hasta: new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60_000) },
        });
        await auditar(req, 'CUENTA_BLOQUEADA', { usuario_id: u.id, entidad: 'usuarios', entidad_id: u.id });
      } else {
        await auditar(req, 'LOGIN_FALLIDO', { usuario_id: u.id, detalle: { motivo: 'contrasena', intento: intentos_fallidos } });
      }
      throw fallo();
    }

    const actualizado = await prisma.usuarios.update({
      where: { id: u.id },
      data: { intentos_fallidos: 0, bloqueado_hasta: null, ultimo_acceso: ahora },
      include: { consultorio: true },
    });
    const token = await crearSesion(u.id, req);
    await auditar(req, 'LOGIN_OK', { usuario_id: u.id });
    res.cookie(COOKIE_SESION, token, opcionesCookie());
    res.json({ usuario: usuarioPublico(actualizado) });
  });

  r.get('/sesion', requiereSesion({ permitirCambioPendiente: true }), (req, res) => {
    res.json({ usuario: usuarioPublico(req.usuario) });
  });

  r.post('/logout', async (req, res) => {
    if (req.sesion) {
      await revocarSesion(req.sesion.id);
      await auditar(req, 'LOGOUT');
    }
    const { maxAge, ...opciones } = opcionesCookie(); // eslint-disable-line no-unused-vars
    res.clearCookie(COOKIE_SESION, opciones);
    res.status(204).end();
  });

  r.post('/cambiar-contrasena', requiereSesion({ permitirCambioPendiente: true }), async (req, res) => {
    const { actual, nueva } = validar(esquemaCambio, req.body);
    const u = req.usuario;
    if (!(await verificarContrasena(u.password_hash, actual))) {
      throw new ErrorApp(400, 'CONTRASENA_ACTUAL_INCORRECTA', 'La contraseña actual no es correcta.');
    }
    if (nueva === actual) throw new ErrorApp(400, 'VALIDACION', 'La nueva contraseña debe ser distinta.', { nueva: ['Debe ser distinta a la actual.'] });
    const local = u.email.split('@')[0].toLowerCase();
    if (local.length >= 4 && nueva.toLowerCase().includes(local)) {
      throw new ErrorApp(400, 'VALIDACION', 'La contraseña no debe contener tu correo.', { nueva: ['No debe contener tu correo.'] });
    }
    const hash = await hashContrasena(nueva);
    await prisma.$transaction(async (tx) => {
      await tx.usuarios.update({ where: { id: u.id }, data: { password_hash: hash, debe_cambiar_contrasena: false } });
      // Las demás sesiones abiertas se cierran; la actual sigue.
      await revocarSesionesDeUsuario(u.id, req.sesion.id, tx);
      await auditar(req, 'CONTRASENA_CAMBIADA', { entidad: 'usuarios', entidad_id: u.id }, tx);
    });
    res.status(204).end();
  });

  return r;
}

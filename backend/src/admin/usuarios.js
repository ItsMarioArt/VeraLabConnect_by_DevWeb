import { Router } from 'express';
import { z } from 'zod';
import { requiereAdmin } from '../auth/middleware.js';
import { email } from '../auth/esquemas.js';
import { revocarSesionesDeUsuario } from '../auth/sesiones.js';
import { prisma } from '../db.js';
import { auditar } from '../lib/auditoria.js';
import { generarContrasenaTemporal, hashContrasena } from '../lib/contrasenas.js';
import { ErrorApp, idDeRuta, noEncontrado, validar } from '../lib/errores.js';
import { usuarioPublico } from '../lib/serializar.js';

const esquemaAlta = z
  .object({
    nombre: z.string().trim().min(2).max(150),
    email,
    rol: z.enum(['ADMIN', 'CONSULTORIO']),
    consultorio_id: z.number().int().positive().nullish(),
  })
  .refine((d) => (d.rol === 'ADMIN') === !d.consultorio_id, {
    message: 'Un usuario CONSULTORIO necesita consultorio; un ADMIN no lleva.',
    path: ['consultorio_id'],
  });

const esquemaCambio = z
  .object({
    nombre: z.string().trim().min(2).max(150),
    email,
    consultorio_id: z.number().int().positive(),
    activo: z.boolean(),
  })
  .partial();

async function exigirConsultorioActivo(id) {
  const c = await prisma.consultorios.findUnique({ where: { id } });
  if (!c?.activo) throw new ErrorApp(400, 'VALIDACION', 'El consultorio no existe o está dado de baja.', { consultorio_id: ['No válido.'] });
}

export const rutasUsuarios = Router();
rutasUsuarios.use(requiereAdmin);

rutasUsuarios.get('/', async (req, res) => {
  const filtro = validar(
    z.object({ consultorio_id: z.coerce.number().int().positive().optional(), activo: z.enum(['true', 'false']).optional() }),
    req.query,
  );
  const usuarios = await prisma.usuarios.findMany({
    where: {
      ...(filtro.consultorio_id ? { consultorio_id: filtro.consultorio_id } : {}),
      ...(filtro.activo ? { activo: filtro.activo === 'true' } : {}),
    },
    include: { consultorio: true },
    orderBy: [{ rol: 'asc' }, { nombre: 'asc' }],
  });
  const ahora = new Date();
  res.json({ usuarios: usuarios.map((u) => ({ ...usuarioPublico(u), bloqueado: !!u.bloqueado_hasta && u.bloqueado_hasta > ahora })) });
});

// La contraseña temporal se devuelve una sola vez, en esta respuesta; nunca se guarda en claro.
rutasUsuarios.post('/', async (req, res) => {
  const datos = validar(esquemaAlta, req.body);
  if (datos.consultorio_id) await exigirConsultorioActivo(datos.consultorio_id);
  const temporal = generarContrasenaTemporal();
  const usuario = await prisma.usuarios.create({
    data: {
      nombre: datos.nombre,
      email: datos.email,
      rol: datos.rol,
      consultorio_id: datos.rol === 'ADMIN' ? null : datos.consultorio_id,
      password_hash: await hashContrasena(temporal),
      debe_cambiar_contrasena: true,
    },
    include: { consultorio: true },
  });
  await auditar(req, 'USUARIO_CREADO', { entidad: 'usuarios', entidad_id: usuario.id, detalle: { rol: usuario.rol } });
  res.status(201).json({ usuario: usuarioPublico(usuario), contrasena_temporal: temporal });
});

rutasUsuarios.patch('/:id', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El usuario');
  const datos = validar(esquemaCambio, req.body);
  const actual = await prisma.usuarios.findUnique({ where: { id } });
  if (!actual) throw noEncontrado('El usuario');

  if (datos.consultorio_id !== undefined) {
    if (actual.rol === 'ADMIN') throw new ErrorApp(400, 'VALIDACION', 'Un ADMIN no pertenece a un consultorio.', { consultorio_id: ['No aplica.'] });
    await exigirConsultorioActivo(datos.consultorio_id);
  }
  if (datos.activo === false && actual.activo) {
    if (id === req.usuario.id) throw new ErrorApp(409, 'NO_PERMITIDO', 'No puedes darte de baja a ti mismo.');
    if (actual.rol === 'ADMIN') {
      const otros = await prisma.usuarios.count({ where: { rol: 'ADMIN', activo: true, id: { not: id } } });
      if (!otros) throw new ErrorApp(409, 'NO_PERMITIDO', 'Debe quedar al menos un ADMIN activo.');
    }
  }

  const usuario = await prisma.$transaction(async (tx) => {
    const u = await tx.usuarios.update({ where: { id }, data: datos, include: { consultorio: true } });
    if (datos.activo === false || datos.consultorio_id !== undefined) await revocarSesionesDeUsuario(id, null, tx);
    await auditar(req, datos.activo === false ? 'USUARIO_BAJA' : 'USUARIO_EDITADO', {
      entidad: 'usuarios', entidad_id: id, detalle: { campos: Object.keys(datos) },
    }, tx);
    return u;
  });
  res.json({ usuario: usuarioPublico(usuario) });
});

rutasUsuarios.post('/:id/resetear-contrasena', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El usuario');
  const temporal = generarContrasenaTemporal();
  const hash = await hashContrasena(temporal);
  await prisma.$transaction(async (tx) => {
    const r = await tx.usuarios.updateMany({
      where: { id },
      data: { password_hash: hash, debe_cambiar_contrasena: true, intentos_fallidos: 0, bloqueado_hasta: null },
    });
    if (!r.count) throw noEncontrado('El usuario');
    // Si el ADMIN se resetea a sí mismo, también pierde la sesión actual.
    await revocarSesionesDeUsuario(id, null, tx);
    await auditar(req, 'CONTRASENA_RESETEADA', { entidad: 'usuarios', entidad_id: id }, tx);
  });
  res.json({ contrasena_temporal: temporal });
});

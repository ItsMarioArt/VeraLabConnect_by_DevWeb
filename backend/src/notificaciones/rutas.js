import { Router } from 'express';
import { requiereSesion } from '../auth/middleware.js';
import { prisma } from '../db.js';
import { idDeRuta, noEncontrado } from '../lib/errores.js';

// Cada usuario solo ve y marca sus propias notificaciones. El frontend consulta cada 15 s.
export const rutasNotificaciones = Router();
rutasNotificaciones.use(requiereSesion());

rutasNotificaciones.get('/', async (req, res) => {
  const [notificaciones, no_leidas] = await Promise.all([
    prisma.notificaciones.findMany({ where: { usuario_id: req.usuario.id }, orderBy: { id: 'desc' }, take: 50 }),
    prisma.notificaciones.count({ where: { usuario_id: req.usuario.id, leida_en: null } }),
  ]);
  res.json({ notificaciones, no_leidas });
});

rutasNotificaciones.post('/leer-todas', async (req, res) => {
  await prisma.notificaciones.updateMany({ where: { usuario_id: req.usuario.id, leida_en: null }, data: { leida_en: new Date() } });
  res.status(204).end();
});

rutasNotificaciones.post('/:id/leer', async (req, res) => {
  const id = idDeRuta(req.params.id, 'La notificación');
  const r = await prisma.notificaciones.updateMany({ where: { id, usuario_id: req.usuario.id, leida_en: null }, data: { leida_en: new Date() } });
  if (!r.count && !(await prisma.notificaciones.count({ where: { id, usuario_id: req.usuario.id } }))) throw noEncontrado('La notificación');
  res.status(204).end();
});

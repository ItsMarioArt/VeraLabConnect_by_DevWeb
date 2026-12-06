import { Router } from 'express';
import { z } from 'zod';
import { requiereAdmin } from '../auth/middleware.js';
import { prisma } from '../db.js';
import { auditar } from '../lib/auditoria.js';
import { idDeRuta, validar } from '../lib/errores.js';

const opcional = (max) => z.string().trim().max(max).nullish().transform((v) => v || null);
const campos = {
  nombre: z.string().trim().min(2).max(150),
  responsable: opcional(150),
  telefono: opcional(30),
  email: z.union([z.literal(''), z.email().max(190)]).nullish().transform((v) => v?.toLowerCase() || null),
  direccion: opcional(255),
};
const esquemaAlta = z.object(campos);
const esquemaCambio = z.object({ ...campos, activo: z.boolean() }).partial();

export const rutasConsultorios = Router();
rutasConsultorios.use(requiereAdmin);

rutasConsultorios.get('/', async (req, res) => {
  const { activo } = validar(z.object({ activo: z.enum(['true', 'false']).optional() }), req.query);
  const consultorios = await prisma.consultorios.findMany({
    where: activo ? { activo: activo === 'true' } : {},
    orderBy: { nombre: 'asc' },
    include: { _count: { select: { usuarios: true, pedidos: true } } },
  });
  res.json({ consultorios });
});

rutasConsultorios.post('/', async (req, res) => {
  const datos = validar(esquemaAlta, req.body);
  const consultorio = await prisma.consultorios.create({ data: datos });
  await auditar(req, 'CONSULTORIO_CREADO', { entidad: 'consultorios', entidad_id: consultorio.id });
  res.status(201).json({ consultorio });
});

rutasConsultorios.patch('/:id', async (req, res) => {
  const id = idDeRuta(req.params.id, 'El consultorio');
  const datos = validar(esquemaCambio, req.body);
  // Dar de baja un consultorio corta al instante las sesiones de sus usuarios (ver sesiones.js).
  const consultorio = await prisma.consultorios.update({ where: { id }, data: datos });
  await auditar(req, datos.activo === false ? 'CONSULTORIO_BAJA' : 'CONSULTORIO_EDITADO', {
    entidad: 'consultorios',
    entidad_id: id,
    detalle: { campos: Object.keys(datos) },
  });
  res.json({ consultorio });
});

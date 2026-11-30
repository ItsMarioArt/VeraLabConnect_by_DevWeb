import { Router } from 'express';
import { z } from 'zod';
import { requiereAdmin, requiereSesion } from '../auth/middleware.js';
import { prisma } from '../db.js';
import { auditar } from '../lib/auditoria.js';
import { ErrorApp, idDeRuta, noEncontrado, validar } from '../lib/errores.js';

// ---- Tipos de prótesis: los consultorios los leen para crear pedidos; solo el ADMIN los edita.
const camposTipo = {
  nombre: z.string().trim().min(2).max(120),
  descripcion: z.string().trim().max(255).nullish().transform((v) => v || null),
  requiere_color: z.boolean(),
  // Sin repetidos y en el orden en que los escribió el ADMIN; así aparecen en el pedido.
  materiales: z
    .array(z.string().trim().min(1).max(100))
    .max(30, 'Como máximo 30 materiales por tipo.')
    .transform((lista) => [...new Set(lista)]),
};
const esquemaTipo = z.object({
  ...camposTipo,
  requiere_color: camposTipo.requiere_color.default(false),
  materiales: camposTipo.materiales.default([]),
});
// Sin valores por omisión: en Zod 4 se aplicarían dentro de partial() y un cambio de nombre
// borraría los materiales.
const esquemaEdicionTipo = z.object({ ...camposTipo, activo: z.boolean() }).partial();

export const rutasTiposProtesis = Router();

rutasTiposProtesis.get('/', requiereSesion(), async (req, res) => {
  const soloActivos = req.usuario.rol !== 'ADMIN';
  const tipos = await prisma.tipos_protesis.findMany({
    where: soloActivos ? { activo: true } : {},
    orderBy: { nombre: 'asc' },
  });
  res.json({ tipos });
});

rutasTiposProtesis.post('/', requiereAdmin, async (req, res) => {
  const tipo = await prisma.tipos_protesis.create({ data: validar(esquemaTipo, req.body) });
  await auditar(req, 'TIPO_PROTESIS_CREADO', { entidad: 'tipos_protesis', entidad_id: tipo.id });
  res.status(201).json({ tipo });
});

rutasTiposProtesis.patch('/:id', requiereAdmin, async (req, res) => {
  const id = idDeRuta(req.params.id, 'El tipo de prótesis');
  const datos = validar(esquemaEdicionTipo, req.body);
  const tipo = await prisma.tipos_protesis.update({ where: { id }, data: datos });
  await auditar(req, 'TIPO_PROTESIS_EDITADO', { entidad: 'tipos_protesis', entidad_id: id, detalle: { campos: Object.keys(datos) } });
  res.json({ tipo });
});

// ---- Categorías de movimiento: solo ADMIN. Las de sistema no se editan.
const esquemaCategoria = z.object({
  nombre: z.string().trim().min(2).max(120),
  tipo: z.enum(['INGRESO', 'GASTO']),
});

export const rutasCategorias = Router();
rutasCategorias.use(requiereAdmin);

rutasCategorias.get('/', async (req, res) => {
  const categorias = await prisma.categorias_movimiento.findMany({ orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }] });
  res.json({ categorias });
});

rutasCategorias.post('/', async (req, res) => {
  const categoria = await prisma.categorias_movimiento.create({ data: validar(esquemaCategoria, req.body) });
  await auditar(req, 'CATEGORIA_CREADA', { entidad: 'categorias_movimiento', entidad_id: categoria.id });
  res.status(201).json({ categoria });
});

rutasCategorias.patch('/:id', async (req, res) => {
  const id = idDeRuta(req.params.id, 'La categoría');
  const datos = validar(esquemaCategoria.extend({ activo: z.boolean() }).partial(), req.body);
  const actual = await prisma.categorias_movimiento.findUnique({ where: { id } });
  if (!actual) throw noEncontrado('La categoría');
  if (actual.es_sistema) throw new ErrorApp(409, 'CATEGORIA_DE_SISTEMA', 'Esta categoría la usa el sistema y no se puede modificar.');
  const categoria = await prisma.categorias_movimiento.update({ where: { id }, data: datos });
  await auditar(req, 'CATEGORIA_EDITADA', { entidad: 'categorias_movimiento', entidad_id: id, detalle: { campos: Object.keys(datos) } });
  res.json({ categoria });
});

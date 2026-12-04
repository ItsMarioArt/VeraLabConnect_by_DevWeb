// Siembra idempotente: catálogos y, si no existe ninguno, el primer ADMIN.
// Uso: npx prisma db seed   (correo opcional en SEED_ADMIN_EMAIL)
import { prisma } from '../src/db.js';
import { generarContrasenaTemporal, hashContrasena } from '../src/lib/contrasenas.js';

export const ESTADOS = [
  { clave: 'RECIBIDO', nombre: 'Recibido', orden: 1, es_final: false },
  { clave: 'EN_DISENO', nombre: 'En diseño', orden: 2, es_final: false },
  { clave: 'EN_FABRICACION', nombre: 'En fabricación', orden: 3, es_final: false },
  { clave: 'TERMINADO', nombre: 'Terminado', orden: 4, es_final: false },
  { clave: 'ENTREGADO', nombre: 'Entregado', orden: 5, es_final: true },
  { clave: 'CANCELADO', nombre: 'Cancelado', orden: 6, es_final: true },
];

// Las dos primeras las usa el sistema al pasar un pedido a ENTREGADO.
export const CATEGORIAS = [
  { nombre: 'Venta de prótesis', tipo: 'INGRESO', es_sistema: true },
  { nombre: 'Costo de producción', tipo: 'COSTO_PRODUCCION', es_sistema: true },
  { nombre: 'Otros ingresos', tipo: 'INGRESO', es_sistema: false },
  { nombre: 'Materiales', tipo: 'GASTO', es_sistema: false },
  { nombre: 'Renta', tipo: 'GASTO', es_sistema: false },
  { nombre: 'Servicios', tipo: 'GASTO', es_sistema: false },
  { nombre: 'Sueldos', tipo: 'GASTO', es_sistema: false },
  { nombre: 'Otros gastos', tipo: 'GASTO', es_sistema: false },
];

// Punto de partida; el ADMIN los ajusta en Catálogos. Los que llevan diente visible piden
// color; una guarda o un modelo de estudio no.
export const TIPOS_PROTESIS = [
  { nombre: 'Corona de zirconia', requiere_color: true, materiales: ['Zirconia monolítica', 'Zirconia multicapa', 'Zirconia estratificada'] },
  { nombre: 'Corona metal-porcelana', requiere_color: true, materiales: ['Metal no precioso', 'Metal semiprecioso', 'Metal precioso'] },
  { nombre: 'Puente fijo', requiere_color: true, materiales: ['Zirconia', 'Metal-porcelana', 'Disilicato de litio', 'PMMA provisional'] },
  { nombre: 'Prótesis parcial removible', requiere_color: true, materiales: ['Cromo-cobalto con acrílico', 'Flexible', 'Acrílico'] },
  { nombre: 'Prótesis total', requiere_color: true, materiales: ['Acrílico termocurado', 'Acrílico de alto impacto'] },
  { nombre: 'Incrustación', requiere_color: true, materiales: ['Disilicato de litio', 'Resina compuesta', 'Zirconia'] },
  { nombre: 'Carilla', requiere_color: true, materiales: ['Disilicato de litio', 'Porcelana feldespática', 'Resina compuesta'] },
  { nombre: 'Corona sobre implante', requiere_color: true, materiales: ['Zirconia atornillada', 'Zirconia cementada', 'Metal-porcelana'] },
  { nombre: 'Guarda oclusal', requiere_color: false, materiales: ['Acrílico rígido', 'Acetato flexible', 'Bilaminado'] },
  { nombre: 'Modelo de estudio', requiere_color: false, materiales: ['Yeso tipo III', 'Yeso tipo IV', 'Impresión 3D'] },
];

export async function sembrarCatalogos(db = prisma) {
  for (const e of ESTADOS) await db.estados_pedido.upsert({ where: { clave: e.clave }, update: e, create: e });
  for (const c of CATEGORIAS) await db.categorias_movimiento.upsert({ where: { nombre: c.nombre }, update: c, create: c });
  for (const t of TIPOS_PROTESIS) {
    const actual = await db.tipos_protesis.findUnique({ where: { nombre: t.nombre } });
    if (!actual) await db.tipos_protesis.create({ data: t });
    // Un tipo que venía de antes de esta columna (sin materiales) toma los valores base;
    // uno que el ADMIN ya configuró no se toca.
    else if (!actual.materiales?.length) await db.tipos_protesis.update({ where: { id: actual.id }, data: t });
  }
}

async function sembrarAdmin() {
  if (await prisma.usuarios.count({ where: { rol: 'ADMIN' } })) {
    console.log('Ya existe al menos un ADMIN; no se crea otro.');
    return;
  }
  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@veralab.local').trim().toLowerCase();
  const temporal = generarContrasenaTemporal();
  await prisma.usuarios.create({
    data: { rol: 'ADMIN', nombre: 'Administrador', email, password_hash: await hashContrasena(temporal) },
  });
  console.log(`ADMIN creado: ${email}`);
  console.log(`Contraseña temporal (se pide cambiarla al entrar; no se vuelve a mostrar): ${temporal}`);
}

if (import.meta.main) {
  try {
    await sembrarCatalogos();
    await sembrarAdmin();
    console.log('Siembra terminada.');
  } finally {
    await prisma.$disconnect();
  }
}

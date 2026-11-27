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

const TIPOS_PROTESIS = [
  'Corona de zirconia',
  'Corona metal-porcelana',
  'Puente fijo',
  'Prótesis parcial removible',
  'Prótesis total',
  'Incrustación',
  'Carilla',
  'Corona sobre implante',
];

export async function sembrarCatalogos(db = prisma) {
  for (const e of ESTADOS) await db.estados_pedido.upsert({ where: { clave: e.clave }, update: e, create: e });
  for (const c of CATEGORIAS) await db.categorias_movimiento.upsert({ where: { nombre: c.nombre }, update: c, create: c });
  for (const nombre of TIPOS_PROTESIS) await db.tipos_protesis.upsert({ where: { nombre }, update: {}, create: { nombre } });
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

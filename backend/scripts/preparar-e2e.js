// Deja la base de Playwright en un estado conocido: migrada, vacía, con catálogos y un
// ADMIN con contraseña temporal conocida. Solo acepta bases cuyo nombre termina en _e2e.
import { execFileSync } from 'node:child_process';

const url = process.env.DATABASE_URL ?? '';
if (!/\/[\w-]+_e2e$/.test(url)) {
  console.error('DATABASE_URL debe apuntar a una base cuyo nombre termine en _e2e.');
  process.exit(1);
}
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { stdio: 'pipe' });

const { prisma } = await import('../src/db.js');
const { sembrarCatalogos } = await import('../prisma/seed.js');
const { hashContrasena } = await import('../src/lib/contrasenas.js');

const TABLAS = ['notificaciones', 'auditoria_eventos', 'movimientos_financieros', 'pedido_archivos', 'pedido_historial_estados',
  'pedidos', 'sesiones', 'usuarios', 'consultorios', 'tipos_protesis', 'categorias_movimiento', 'estados_pedido'];
await prisma.movimientos_financieros.updateMany({ data: { reemplaza_a_id: null } });
for (const t of TABLAS) await prisma.$executeRawUnsafe(`DELETE FROM \`${t}\``);
await sembrarCatalogos();
await prisma.usuarios.create({
  data: { rol: 'ADMIN', nombre: 'Laura Vera', email: 'admin@e2e.mx', password_hash: await hashContrasena('temporal-e2e'), debe_cambiar_contrasena: true },
});
await prisma.$disconnect();
console.log('Base e2e lista.');

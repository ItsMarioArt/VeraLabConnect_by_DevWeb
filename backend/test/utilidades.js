import request from 'supertest';
import { crearApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { hashContrasena } from '../src/lib/contrasenas.js';
import { sembrarCatalogos } from '../prisma/seed.js';
import { diaLocal, primeraFechaEntrega } from '../src/lib/fechas.js';
import { materialesDe } from '../src/pedidos/reglas.js';

export const ORIGEN = 'http://localhost:5173';
export const CONTRASENA = 'contrasena-de-prueba-1';

// Orden inverso a las llaves foráneas.
const TABLAS = [
  'notificaciones',
  'auditoria_eventos',
  'movimientos_financieros',
  'pedido_archivos',
  'pedido_historial_estados',
  'pedidos',
  'sesiones',
  'usuarios',
  'consultorios',
  'tipos_protesis',
  'categorias_movimiento',
  'estados_pedido',
];

export async function limpiarBD() {
  await prisma.movimientos_financieros.updateMany({ data: { reemplaza_a_id: null } });
  for (const t of TABLAS) await prisma.$executeRawUnsafe(`DELETE FROM \`${t}\``);
  await sembrarCatalogos();
}

let hashComun;
export async function crearConsultorio(nombre = `Consultorio ${Math.random().toString(36).slice(2, 8)}`) {
  return prisma.consultorios.create({ data: { nombre } });
}

export async function crearUsuario({ rol = 'CONSULTORIO', consultorio_id, email, debe_cambiar_contrasena = false, activo = true } = {}) {
  hashComun ??= await hashContrasena(CONTRASENA);
  if (rol === 'CONSULTORIO' && !consultorio_id) consultorio_id = (await crearConsultorio()).id;
  return prisma.usuarios.create({
    data: {
      rol,
      consultorio_id: rol === 'ADMIN' ? null : consultorio_id,
      nombre: `Usuario ${rol}`,
      email: email ?? `${rol.toLowerCase()}-${Math.random().toString(36).slice(2, 10)}@prueba.mx`,
      password_hash: hashComun,
      debe_cambiar_contrasena,
      activo,
    },
  });
}

/**
 * Cliente de prueba que guarda la cookie a mano: el cookie jar de supertest no reenvía
 * cookies Secure por HTTP, y la cookie de sesión siempre es Secure.
 */
export function cliente(app = crearApp()) {
  let cookie = '';
  const conCabeceras = (r) => {
    r.set('Origin', ORIGEN);
    if (cookie) r.set('Cookie', cookie);
    return r;
  };
  const guardar = (res) => {
    const nueva = res.headers['set-cookie']?.find((c) => c.startsWith('vl_sesion='));
    if (nueva) cookie = nueva.split(';')[0];
    return res;
  };
  const api = request(app);
  const c = {
    get: (url) => conCabeceras(api.get(url)),
    post: (url) => conCabeceras(api.post(url)),
    patch: (url) => conCabeceras(api.patch(url)),
    put: (url) => conCabeceras(api.put(url)),
    delete: (url) => conCabeceras(api.delete(url)),
    async login(email, contrasena = CONTRASENA) {
      return guardar(await c.post('/api/auth/login').send({ email, contrasena }));
    },
    get cookie() {
      return cookie;
    },
    set cookie(v) {
      cookie = v;
    },
  };
  return c;
}

/** Crea un usuario y devuelve un cliente con su sesión ya iniciada. */
export async function sesionDe(opciones, app) {
  const usuario = await crearUsuario(opciones);
  const c = cliente(app);
  const res = await c.login(usuario.email);
  if (res.status !== 200) throw new Error(`login de prueba falló: ${res.status} ${JSON.stringify(res.body)}`);
  return { usuario, c };
}

/** Cuerpo válido para crear un pedido del tipo: su color y material, y la primera fecha posible. */
export function datosPedido(tipo, extra = {}) {
  return {
    tipo_protesis_id: tipo.id,
    paciente: 'Juan Pérez',
    piezas: [11, 21],
    fecha_entrega_solicitada: primeraFechaEntrega(diaLocal()),
    ...(tipo.requiere_color ? { color: 'A2' } : {}),
    ...(materialesDe(tipo).length ? { material: materialesDe(tipo)[0] } : {}),
    ...extra,
  };
}

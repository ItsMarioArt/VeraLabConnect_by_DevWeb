import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { CONTRASENA, cliente, crearConsultorio, crearUsuario, limpiarBD, sesionDe } from './utilidades.js';

beforeEach(limpiarBD);
afterAll(() => prisma.$disconnect());

describe('acceso a rutas de ADMIN', () => {
  const rutas = [
    ['get', '/api/consultorios'],
    ['post', '/api/consultorios'],
    ['patch', '/api/consultorios/1'],
    ['get', '/api/usuarios'],
    ['post', '/api/usuarios'],
    ['patch', '/api/usuarios/1'],
    ['post', '/api/usuarios/1/resetear-contrasena'],
    ['post', '/api/tipos-protesis'],
    ['patch', '/api/tipos-protesis/1'],
    ['get', '/api/categorias-movimiento'],
    ['post', '/api/categorias-movimiento'],
    ['patch', '/api/categorias-movimiento/1'],
  ];

  it.each(rutas)('%s %s: 401 sin sesión y 403 para CONSULTORIO', async (metodo, ruta) => {
    expect((await cliente()[metodo](ruta).send({})).status).toBe(401);
    const { c } = await sesionDe({ rol: 'CONSULTORIO' });
    const res = await c[metodo](ruta).send({});
    expect(res.status).toBe(403);
    expect(res.body.error.codigo).toBe('PROHIBIDO');
  });

  it('un ADMIN con contraseña temporal pendiente tampoco entra', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN', debe_cambiar_contrasena: true });
    const res = await c.get('/api/usuarios');
    expect(res.status).toBe(403);
    expect(res.body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
  });
});

describe('consultorios', () => {
  it('crea, lista, edita y da de baja', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const alta = await c.post('/api/consultorios').send({ nombre: 'Dental Norte', email: 'CONTACTO@norte.mx' });
    expect(alta.status).toBe(201);
    expect(alta.body.consultorio).toMatchObject({ nombre: 'Dental Norte', email: 'contacto@norte.mx', activo: true });

    const id = alta.body.consultorio.id;
    expect((await c.patch(`/api/consultorios/${id}`).send({ telefono: '4271234567' })).body.consultorio.telefono).toBe('4271234567');
    expect((await c.patch(`/api/consultorios/${id}`).send({ activo: false })).body.consultorio.activo).toBe(false);
    expect((await c.get('/api/consultorios?activo=true')).body.consultorios).toHaveLength(0);
  });

  it('rechaza nombres repetidos con 409', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    await c.post('/api/consultorios').send({ nombre: 'Repetido' });
    const res = await c.post('/api/consultorios').send({ nombre: 'Repetido' });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('DUPLICADO');
  });

  it('dar de baja un consultorio corta las sesiones de sus usuarios', async () => {
    const { c: admin } = await sesionDe({ rol: 'ADMIN' });
    const { c, usuario } = await sesionDe({ rol: 'CONSULTORIO' });
    await admin.patch(`/api/consultorios/${usuario.consultorio_id}`).send({ activo: false });
    expect((await c.get('/api/auth/sesion')).status).toBe(401);
  });

  it('responde 404 con un id que no existe o no es número', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    expect((await c.patch('/api/consultorios/999999').send({ nombre: 'X y Z' })).status).toBe(404);
    expect((await c.patch('/api/consultorios/abc').send({ nombre: 'X y Z' })).status).toBe(404);
  });
});

describe('usuarios', () => {
  it('crea un usuario de consultorio con contraseña temporal de un solo uso', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const consultorio = await crearConsultorio();
    const alta = await c.post('/api/usuarios').send({ nombre: 'Dra. Ruiz', email: 'Ruiz@Norte.mx', rol: 'CONSULTORIO', consultorio_id: consultorio.id });
    expect(alta.status).toBe(201);
    expect(alta.body.usuario).toMatchObject({ email: 'ruiz@norte.mx', debe_cambiar_contrasena: true, consultorio_id: consultorio.id });
    expect(alta.body.contrasena_temporal).toMatch(/^[A-Za-z2-9]{12}$/);

    const guardado = await prisma.usuarios.findUnique({ where: { id: alta.body.usuario.id } });
    expect(guardado.password_hash).toMatch(/^\$argon2id\$/);
    expect(guardado.password_hash).not.toContain(alta.body.contrasena_temporal);

    const nuevo = cliente();
    expect((await nuevo.login('ruiz@norte.mx', alta.body.contrasena_temporal)).status).toBe(200);
    expect((await nuevo.get('/api/tipos-protesis')).body.error.codigo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
    await nuevo.post('/api/auth/cambiar-contrasena').send({ actual: alta.body.contrasena_temporal, nueva: 'mi-contrasena-nueva' });
    expect((await nuevo.get('/api/tipos-protesis')).status).toBe(200);
  });

  it('exige consultorio a CONSULTORIO y lo prohíbe a ADMIN', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const consultorio = await crearConsultorio();
    expect((await c.post('/api/usuarios').send({ nombre: 'Sin consultorio', email: 'a@x.mx', rol: 'CONSULTORIO' })).status).toBe(400);
    expect((await c.post('/api/usuarios').send({ nombre: 'Admin con', email: 'b@x.mx', rol: 'ADMIN', consultorio_id: consultorio.id })).status).toBe(400);
    await prisma.consultorios.update({ where: { id: consultorio.id }, data: { activo: false } });
    expect((await c.post('/api/usuarios').send({ nombre: 'Con baja', email: 'c@x.mx', rol: 'CONSULTORIO', consultorio_id: consultorio.id })).status).toBe(400);
  });

  it('rechaza correos repetidos sin importar mayúsculas', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    await crearUsuario({ email: 'dup@x.mx' });
    expect((await c.post('/api/usuarios').send({ nombre: 'Dup', email: 'DUP@x.mx', rol: 'ADMIN' })).status).toBe(409);
  });

  it('la lista no expone hashes y marca cuentas bloqueadas', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const u = await crearUsuario();
    await prisma.usuarios.update({ where: { id: u.id }, data: { bloqueado_hasta: new Date(Date.now() + 60_000) } });
    const { usuarios } = (await c.get('/api/usuarios')).body;
    expect(JSON.stringify(usuarios)).not.toMatch(/argon2|password_hash/);
    expect(usuarios.find((x) => x.id === u.id).bloqueado).toBe(true);
  });

  it('dar de baja a un usuario cierra sus sesiones', async () => {
    const { c: admin } = await sesionDe({ rol: 'ADMIN' });
    const { c, usuario } = await sesionDe();
    expect((await admin.patch(`/api/usuarios/${usuario.id}`).send({ activo: false })).status).toBe(200);
    expect((await c.get('/api/auth/sesion')).status).toBe(401);
    expect((await cliente().login(usuario.email)).status).toBe(401);
  });

  it('un ADMIN no puede darse de baja ni dejar el sistema sin ADMIN activo', async () => {
    const { c, usuario } = await sesionDe({ rol: 'ADMIN' });
    expect((await c.patch(`/api/usuarios/${usuario.id}`).send({ activo: false })).status).toBe(409);

    const otro = await crearUsuario({ rol: 'ADMIN' });
    expect((await c.patch(`/api/usuarios/${otro.id}`).send({ activo: false })).status).toBe(200);
    expect(await prisma.usuarios.count({ where: { rol: 'ADMIN', activo: true } })).toBe(1);
  });

  it('resetear la contraseña desbloquea, obliga a cambiarla y cierra sesiones', async () => {
    const { c: admin } = await sesionDe({ rol: 'ADMIN' });
    const { c, usuario } = await sesionDe();
    await prisma.usuarios.update({ where: { id: usuario.id }, data: { bloqueado_hasta: new Date(Date.now() + 600_000), intentos_fallidos: 2 } });

    const res = await admin.post(`/api/usuarios/${usuario.id}/resetear-contrasena`);
    expect(res.status).toBe(200);
    expect((await c.get('/api/auth/sesion')).status).toBe(401);
    expect((await cliente().login(usuario.email, CONTRASENA)).status).toBe(401);

    const nuevo = cliente();
    const login = await nuevo.login(usuario.email, res.body.contrasena_temporal);
    expect(login.status).toBe(200);
    expect(login.body.usuario.debe_cambiar_contrasena).toBe(true);
    expect(await prisma.auditoria_eventos.count({ where: { accion: 'CONTRASENA_RESETEADA', entidad_id: usuario.id } })).toBe(1);
  });
});

describe('catálogos', () => {
  it('el consultorio ve solo tipos de prótesis activos; el ADMIN ve todos', async () => {
    const { c: admin } = await sesionDe({ rol: 'ADMIN' });
    const { c } = await sesionDe();
    const total = (await admin.get('/api/tipos-protesis')).body.tipos.length;
    const [primero] = (await admin.get('/api/tipos-protesis')).body.tipos;
    await admin.patch(`/api/tipos-protesis/${primero.id}`).send({ activo: false });

    expect((await admin.get('/api/tipos-protesis')).body.tipos).toHaveLength(total);
    const visibles = (await c.get('/api/tipos-protesis')).body.tipos;
    expect(visibles).toHaveLength(total - 1);
    expect(visibles.some((t) => t.id === primero.id)).toBe(false);
  });

  it('las categorías de sistema no se pueden editar', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const sistema = await prisma.categorias_movimiento.findFirst({ where: { es_sistema: true } });
    const res = await c.patch(`/api/categorias-movimiento/${sistema.id}`).send({ nombre: 'Otro nombre' });
    expect(res.status).toBe(409);
    expect((await c.post('/api/categorias-movimiento').send({ nombre: 'Publicidad', tipo: 'GASTO' })).status).toBe(201);
    expect((await c.post('/api/categorias-movimiento').send({ nombre: 'Truco', tipo: 'COSTO_PRODUCCION' })).status).toBe(400);
  });
});

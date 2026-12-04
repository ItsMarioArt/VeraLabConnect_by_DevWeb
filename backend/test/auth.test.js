import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { CONTRASENA, cliente, crearUsuario, limpiarBD, ORIGEN, sesionDe } from './utilidades.js';

beforeEach(limpiarBD);
afterAll(() => prisma.$disconnect());

const tokenDe = (c) => c.cookie.split('=')[1];
const hash = (t) => createHash('sha256').update(t).digest('hex');

describe('login', () => {
  it('inicia sesión y pone una cookie httpOnly, Secure y SameSite=Strict', async () => {
    const u = await crearUsuario({ email: 'dra@prueba.mx' });
    const res = await cliente().login('  DRA@prueba.mx ');

    expect(res.status).toBe(200);
    expect(res.body.usuario).toMatchObject({ id: u.id, email: 'dra@prueba.mx', rol: 'CONSULTORIO' });
    expect(res.body.usuario).not.toHaveProperty('password_hash');
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^vl_sesion=[\w-]{43};/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
  });

  it('guarda solo el hash del token, nunca el token', async () => {
    const { c, usuario } = await sesionDe();
    const [sesion] = await prisma.sesiones.findMany({ where: { usuario_id: usuario.id } });
    expect(sesion.token_hash).toBe(hash(tokenDe(c)));
    expect(sesion.token_hash).not.toContain(tokenDe(c));
  });

  it('responde lo mismo con correo inexistente que con contraseña incorrecta', async () => {
    await crearUsuario({ email: 'existe@prueba.mx' });
    const a = await cliente().login('no-existe@prueba.mx');
    const b = await cliente().login('existe@prueba.mx', 'otra-contrasena');
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
    expect(a.headers['set-cookie']).toBeUndefined();
  });

  it('bloquea la cuenta 15 minutos al tercer intento fallido, aun con la contraseña correcta', async () => {
    const u = await crearUsuario();
    const c = cliente();
    for (let i = 0; i < 3; i++) expect((await c.login(u.email, 'mala')).status).toBe(401);

    const bloqueado = await prisma.usuarios.findUnique({ where: { id: u.id } });
    const minutos = (bloqueado.bloqueado_hasta - Date.now()) / 60_000;
    expect(minutos).toBeGreaterThan(14);
    expect(minutos).toBeLessThanOrEqual(15);

    const correcta = await c.login(u.email);
    expect(correcta.status).toBe(401);
    expect(correcta.body).toEqual((await c.login('nadie@prueba.mx')).body);
    expect(await prisma.auditoria_eventos.count({ where: { accion: 'CUENTA_BLOQUEADA', usuario_id: u.id } })).toBe(1);
  });

  it('permite entrar cuando el bloqueo ya venció', async () => {
    const u = await crearUsuario();
    await prisma.usuarios.update({ where: { id: u.id }, data: { bloqueado_hasta: new Date(Date.now() - 1000) } });
    expect((await cliente().login(u.email)).status).toBe(200);
  });

  it('un login correcto reinicia el contador de intentos', async () => {
    const u = await crearUsuario();
    const c = cliente();
    await c.login(u.email, 'mala');
    await c.login(u.email, 'mala');
    expect((await c.login(u.email)).status).toBe(200);
    expect((await prisma.usuarios.findUnique({ where: { id: u.id } })).intentos_fallidos).toBe(0);
  });

  it('limita los intentos por IP aunque sean a cuentas distintas', async () => {
    const c = cliente(crearApp({ limiteLoginPorIp: 3 }));
    for (let i = 0; i < 3; i++) expect((await c.login(`x${i}@prueba.mx`, 'mala')).status).toBe(401);
    const res = await c.login('x9@prueba.mx', 'mala');
    expect(res.status).toBe(429);
    expect(res.body.error.codigo).toBe('DEMASIADOS_INTENTOS');
  });

  it('rechaza usuarios dados de baja y usuarios de consultorios dados de baja', async () => {
    const inactivo = await crearUsuario({ activo: false });
    expect((await cliente().login(inactivo.email)).status).toBe(401);

    const u = await crearUsuario();
    await prisma.consultorios.update({ where: { id: u.consultorio_id }, data: { activo: false } });
    expect((await cliente().login(u.email)).status).toBe(401);
  });

  it('valida el cuerpo', async () => {
    const res = await cliente().post('/api/auth/login').send({ email: 'a@b.mx' });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('VALIDACION');
  });
});

describe('sesión', () => {
  it('GET /api/auth/sesion devuelve el usuario con sesión y 401 sin ella', async () => {
    const { c, usuario } = await sesionDe();
    expect((await c.get('/api/auth/sesion')).body.usuario.id).toBe(usuario.id);
    expect((await cliente().get('/api/auth/sesion')).status).toBe(401);
  });

  it('rechaza un token inventado', async () => {
    const c = cliente();
    c.cookie = 'vl_sesion=token-inventado';
    expect((await c.get('/api/auth/sesion')).status).toBe(401);
  });

  it('expira por inactividad', async () => {
    const { c, usuario } = await sesionDe();
    await prisma.sesiones.updateMany({ where: { usuario_id: usuario.id }, data: { ultimo_uso: new Date(Date.now() - 121 * 60_000) } });
    expect((await c.get('/api/auth/sesion')).status).toBe(401);
    const [s] = await prisma.sesiones.findMany({ where: { usuario_id: usuario.id } });
    expect(s.revocada_en).not.toBeNull();
  });

  it('expira al llegar al límite absoluto aunque haya actividad', async () => {
    const { c, usuario } = await sesionDe();
    await prisma.sesiones.updateMany({ where: { usuario_id: usuario.id }, data: { expira_en: new Date(Date.now() - 1000) } });
    expect((await c.get('/api/auth/sesion')).status).toBe(401);
  });

  it('se corta al dar de baja al usuario', async () => {
    const { c, usuario } = await sesionDe();
    await prisma.usuarios.update({ where: { id: usuario.id }, data: { activo: false } });
    expect((await c.get('/api/auth/sesion')).status).toBe(401);
  });

  it('logout revoca la sesión en el servidor y borra la cookie', async () => {
    const { c } = await sesionDe();
    const token = c.cookie;
    const res = await c.post('/api/auth/logout');
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toMatch(/^vl_sesion=;/);

    c.cookie = token; // aunque el navegador conservara la cookie, ya no sirve
    expect((await c.get('/api/auth/sesion')).status).toBe(401);
  });
});

describe('contraseña temporal', () => {
  it('solo deja ver la sesión, cambiar la contraseña y salir hasta que se cambie', async () => {
    const { c } = await sesionDe({ debe_cambiar_contrasena: true });
    expect((await c.get('/api/auth/sesion')).body.usuario.debe_cambiar_contrasena).toBe(true);

    const cambio = await c.post('/api/auth/cambiar-contrasena').send({ actual: CONTRASENA, nueva: 'una-nueva-segura' });
    expect(cambio.status).toBe(204);
    expect((await c.get('/api/auth/sesion')).body.usuario.debe_cambiar_contrasena).toBe(false);
  });

  it('al cambiarla cierra las demás sesiones y conserva la actual', async () => {
    const u = await crearUsuario();
    const a = cliente();
    const b = cliente();
    await a.login(u.email);
    await b.login(u.email);

    expect((await a.post('/api/auth/cambiar-contrasena').send({ actual: CONTRASENA, nueva: 'una-nueva-segura' })).status).toBe(204);
    expect((await a.get('/api/auth/sesion')).status).toBe(200);
    expect((await b.get('/api/auth/sesion')).status).toBe(401);
    expect((await cliente().login(u.email, 'una-nueva-segura')).status).toBe(200);
  });

  it('pide la contraseña actual correcta y una nueva válida', async () => {
    const { c } = await sesionDe({ email: 'lucia.mendez@prueba.mx' });
    const mal = await c.post('/api/auth/cambiar-contrasena').send({ actual: 'otra', nueva: 'una-nueva-segura' });
    expect(mal.body.error.codigo).toBe('CONTRASENA_ACTUAL_INCORRECTA');
    const corta = await c.post('/api/auth/cambiar-contrasena').send({ actual: CONTRASENA, nueva: 'corta' });
    expect(corta.body.error.detalles.nueva).toBeDefined();
    const igual = await c.post('/api/auth/cambiar-contrasena').send({ actual: CONTRASENA, nueva: CONTRASENA });
    expect(igual.status).toBe(400);
    const correo = await c.post('/api/auth/cambiar-contrasena').send({ actual: CONTRASENA, nueva: 'LUCIA.MENDEZ2026' });
    expect(correo.status).toBe(400);
  });
});

describe('protecciones generales', () => {
  it('rechaza peticiones que cambian datos sin el origen del frontend', async () => {
    const app = crearApp();
    const sinOrigen = await request(app).post('/api/auth/login').send({ email: 'a@b.mx', contrasena: 'x' });
    const otroOrigen = await request(app).post('/api/auth/login').set('Origin', 'https://malo.example').send({});
    expect(sinOrigen.status).toBe(403);
    expect(otroOrigen.body.error.codigo).toBe('ORIGEN_INVALIDO');
  });

  it('responde JSON mal formado con 400 y sin detalles internos', async () => {
    const res = await request(crearApp()).post('/api/auth/login').set('Origin', ORIGEN).set('Content-Type', 'application/json').send('{malo');
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('CUERPO_INVALIDO');
  });

  it('pone cabeceras de seguridad y no-store, y no expone Express', async () => {
    const res = await request(crearApp()).get('/api/salud');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

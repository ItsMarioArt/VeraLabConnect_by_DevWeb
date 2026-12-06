import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db.js';
import { crearUsuario, datosPedido, limpiarBD, sesionDe } from './utilidades.js';

// S3 simulado: las pruebas no salen a internet.
const s3 = vi.hoisted(() => ({ tamanos: new Map() }));
vi.mock('../src/lib/almacenamiento.js', () => ({
  urlSubida: vi.fn(async (key) => `https://s3.test/${key}?firma=subida`),
  urlDescarga: vi.fn(async (key) => `https://s3.test/${key}?firma=descarga`),
  tamanoObjeto: vi.fn(async (key) => s3.tamanos.get(key) ?? null),
}));

beforeEach(async () => {
  s3.tamanos.clear();
  await limpiarBD();
});
afterAll(() => prisma.$disconnect());

async function escenario() {
  const admin = await sesionDe({ rol: 'ADMIN' });
  const a = await sesionDe({ rol: 'CONSULTORIO' });
  const b = await sesionDe({ rol: 'CONSULTORIO' });
  const tipo = await prisma.tipos_protesis.findUnique({ where: { nombre: 'Corona de zirconia' } });
  return { admin, a, b, tipo };
}

async function crearPedido(c, tipo, extra = {}) {
  const res = await c.post('/api/pedidos').send(datosPedido(tipo, extra));
  expect(res.status).toBe(201);
  return res.body.pedido;
}

async function avanzarHasta(admin, id, estados) {
  for (const estado of estados) expect((await admin.post(`/api/pedidos/${id}/estado`).send({ estado })).status).toBe(200);
}

describe('crear y consultar', () => {
  it('el consultorio crea un pedido en RECIBIDO, con historial y aviso a los ADMIN', async () => {
    const { admin, a, tipo } = await escenario();
    const datos = datosPedido(tipo, { consultorio_id: 999 });
    const p = await crearPedido(a.c, tipo, datos);

    expect(p).toMatchObject({ estado: { clave: 'RECIBIDO' }, consultorio_id: a.usuario.consultorio_id, folio: expect.stringMatching(/^VL-\d{5}$/) });
    expect(p.fecha_entrega_solicitada).toBe(`${datos.fecha_entrega_solicitada}T00:00:00.000Z`);
    expect(p).toMatchObject({ piezas: [11, 21], color: 'A2', material: 'Zirconia monolítica' });
    const historial = await prisma.pedido_historial_estados.findMany({ where: { pedido_id: p.id } });
    expect(historial).toHaveLength(1);
    expect(historial[0].estado_anterior_id).toBeNull();
    const avisos = (await admin.c.get('/api/notificaciones')).body;
    expect(avisos.no_leidas).toBe(1);
    expect(avisos.notificaciones[0].tipo).toBe('PEDIDO_NUEVO');
  });

  it('el ADMIN crea pedidos a nombre de un consultorio y debe indicarlo', async () => {
    const { admin, a, tipo } = await escenario();
    expect((await admin.c.post('/api/pedidos').send(datosPedido(tipo))).status).toBe(400);
    const p = await crearPedido(admin.c, tipo, { consultorio_id: a.usuario.consultorio_id });
    expect(p.consultorio_id).toBe(a.usuario.consultorio_id);
  });

  it('rechaza tipos de prótesis inactivos', async () => {
    const { a, tipo } = await escenario();
    await prisma.tipos_protesis.update({ where: { id: tipo.id }, data: { activo: false } });
    expect((await a.c.post('/api/pedidos').send(datosPedido(tipo))).status).toBe(400);
  });

  it('el consultorio nunca ve el costo de producción; el ADMIN sí', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '1500.00', costo_produccion: '600.50' });

    const vistaA = (await a.c.get(`/api/pedidos/${p.id}`)).body.pedido;
    expect(vistaA.precio_venta).toBe('1500');
    expect(vistaA).not.toHaveProperty('costo_produccion');
    expect((await a.c.get('/api/pedidos')).body.pedidos[0]).not.toHaveProperty('costo_produccion');
    expect((await admin.c.get(`/api/pedidos/${p.id}`)).body.pedido.costo_produccion).toBe('600.5');
  });

  it('filtra por estado y busca por paciente, con paginación', async () => {
    const { admin, a, tipo } = await escenario();
    const p1 = await crearPedido(a.c, tipo, { paciente: 'María López' });
    await crearPedido(a.c, tipo, { paciente: 'Pedro Gómez' });
    await avanzarHasta(admin.c, p1.id, ['EN_DISENO']);

    expect((await a.c.get('/api/pedidos?estado=EN_DISENO')).body.pedidos.map((p) => p.id)).toEqual([p1.id]);
    expect((await a.c.get('/api/pedidos?q=Gómez')).body.total).toBe(1);
    const pagina = (await a.c.get('/api/pedidos?por_pagina=1&pagina=2')).body;
    expect(pagina).toMatchObject({ total: 2, pagina: 2, por_pagina: 1 });
    expect(pagina.pedidos).toHaveLength(1);
  });
});

describe('acceso cruzado entre consultorios', () => {
  it('B no ve, edita, cancela ni toca archivos de un pedido de A (siempre 404)', async () => {
    const { a, b, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    const subida = await a.c.post(`/api/pedidos/${p.id}/archivos`).send({ nombre: 'escaneo.stl', tipo_mime: 'model/stl', tamano_bytes: 100 });
    const archivoId = subida.body.archivo.id;
    await prisma.pedido_archivos.update({ where: { id: archivoId }, data: { confirmado_en: new Date() } });

    const intentos = [
      b.c.get(`/api/pedidos/${p.id}`),
      b.c.patch(`/api/pedidos/${p.id}`).send({ paciente: 'Cambiado' }),
      b.c.post(`/api/pedidos/${p.id}/cancelar`).send({ motivo: 'No es mío' }),
      b.c.post(`/api/pedidos/${p.id}/archivos`).send({ nombre: 'x.pdf', tipo_mime: 'application/pdf', tamano_bytes: 10 }),
      b.c.post(`/api/pedidos/${p.id}/archivos/${archivoId}/confirmar`),
      b.c.get(`/api/pedidos/${p.id}/archivos/${archivoId}/descarga`),
      b.c.delete(`/api/pedidos/${p.id}/archivos/${archivoId}`),
    ];
    for (const res of await Promise.all(intentos)) expect(res.status).toBe(404);

    const intacto = await prisma.pedidos.findUnique({ where: { id: p.id }, include: { estado: true } });
    expect(intacto.paciente).toBe('Juan Pérez');
    expect(intacto.estado.clave).toBe('RECIBIDO');
    expect(await prisma.pedido_archivos.count({ where: { pedido_id: p.id, activo: true } })).toBe(1);
  });

  it('la lista de B no incluye pedidos de A aunque pida su consultorio_id', async () => {
    const { a, b, tipo } = await escenario();
    await crearPedido(a.c, tipo);
    const propio = await crearPedido(b.c, tipo);
    const lista = (await b.c.get(`/api/pedidos?consultorio_id=${a.usuario.consultorio_id}`)).body;
    expect(lista.pedidos.map((p) => p.id)).toEqual([propio.id]);
    expect(lista.total).toBe(1);
  });

  it('dos usuarios del mismo consultorio sí comparten pedidos', async () => {
    const { a, tipo } = await escenario();
    const companero = await sesionDe({ rol: 'CONSULTORIO', consultorio_id: a.usuario.consultorio_id });
    const p = await crearPedido(a.c, tipo);
    expect((await companero.c.get(`/api/pedidos/${p.id}`)).status).toBe(200);
  });

  it('un CONSULTORIO no puede cambiar estados ni precios, ni de sus propios pedidos', async () => {
    const { a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    expect((await a.c.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'EN_DISENO' })).status).toBe(403);
    expect((await a.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '1' })).status).toBe(403);
  });

  it('la ruta de notificaciones solo muestra y marca las propias', async () => {
    const { admin, a, b, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await avanzarHasta(admin.c, p.id, ['EN_DISENO']);
    const [aviso] = (await a.c.get('/api/notificaciones')).body.notificaciones;
    expect(aviso.tipo).toBe('CAMBIO_ESTADO');
    expect((await b.c.get('/api/notificaciones')).body.notificaciones).toHaveLength(0);
    expect((await b.c.post(`/api/notificaciones/${aviso.id}/leer`)).status).toBe(404);
    expect((await a.c.post(`/api/notificaciones/${aviso.id}/leer`)).status).toBe(204);
    expect((await a.c.get('/api/notificaciones')).body.no_leidas).toBe(0);
  });
});

describe('reglas de estado', () => {
  it('se edita y se cancela solo en RECIBIDO', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    expect((await a.c.patch(`/api/pedidos/${p.id}`).send({ color: 'B1' })).body.pedido.color).toBe('B1');

    await avanzarHasta(admin.c, p.id, ['EN_DISENO']);
    expect((await a.c.patch(`/api/pedidos/${p.id}`).send({ color: 'A3' })).status).toBe(409);
    expect((await a.c.post(`/api/pedidos/${p.id}/cancelar`).send({ motivo: 'Ya no' })).status).toBe(409);
  });

  it('cancelar guarda el motivo en el pedido y en el historial', async () => {
    const { a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    const res = await a.c.post(`/api/pedidos/${p.id}/cancelar`).send({ motivo: 'El paciente no regresó' });
    expect(res.body.pedido).toMatchObject({ estado: { clave: 'CANCELADO' }, motivo_cancelacion: 'El paciente no regresó' });
    const { historial } = (await a.c.get(`/api/pedidos/${p.id}`)).body.pedido;
    expect(historial.at(-1)).toMatchObject({ estado_anterior: { clave: 'RECIBIDO' }, estado_nuevo: { clave: 'CANCELADO' }, comentario: 'El paciente no regresó' });
  });

  it('si cancela el consultorio, el laboratorio recibe un aviso con el motivo', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await a.c.post(`/api/pedidos/${p.id}/cancelar`).send({ motivo: 'El paciente no regresó' });
    const { notificaciones } = (await admin.c.get('/api/notificaciones')).body;
    expect(notificaciones[0]).toMatchObject({ tipo: 'PEDIDO_CANCELADO', pedido_id: p.id });
    expect(notificaciones[0].mensaje).toContain('Motivo: El paciente no regresó');
  });

  it('solo avanza; no retrocede ni se salta TERMINADO para entregar', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '100', costo_produccion: '40' });
    expect((await admin.c.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'ENTREGADO' })).body.error.codigo).toBe('TRANSICION_INVALIDA');
    await avanzarHasta(admin.c, p.id, ['EN_FABRICACION']);
    expect((await admin.c.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'EN_DISENO' })).status).toBe(409);
    expect((await admin.c.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'CANCELADO' })).status).toBe(400);
  });

  it('cada cambio agrega una fila al historial y nunca modifica las anteriores', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    const primera = await prisma.pedido_historial_estados.findFirst({ where: { pedido_id: p.id } });
    await avanzarHasta(admin.c, p.id, ['EN_DISENO', 'EN_FABRICACION', 'TERMINADO']);
    const filas = await prisma.pedido_historial_estados.findMany({ where: { pedido_id: p.id }, orderBy: { id: 'asc' }, include: { estado_nuevo: true } });
    expect(filas.map((f) => f.estado_nuevo.clave)).toEqual(['RECIBIDO', 'EN_DISENO', 'EN_FABRICACION', 'TERMINADO']);
    const { estado_nuevo, ...filaOriginal } = filas[0]; // eslint-disable-line no-unused-vars
    expect(filaOriginal).toEqual(primera);
  });
});

describe('entrega', () => {
  it('exige precio y costo mayores que cero', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await avanzarHasta(admin.c, p.id, ['TERMINADO']);
    expect((await admin.c.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'ENTREGADO' })).body.error.codigo).toBe('FALTAN_PRECIOS');
    await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '100', costo_produccion: '0' });
    expect((await admin.c.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'ENTREGADO' })).status).toBe(409);
    expect(await prisma.movimientos_financieros.count()).toBe(0);
  });

  it('crea el INGRESO y el COSTO_PRODUCCION con los montos exactos y avisa al consultorio', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '2450.75', costo_produccion: 980.1 });
    await avanzarHasta(admin.c, p.id, ['TERMINADO', 'ENTREGADO']);

    const movs = await prisma.movimientos_financieros.findMany({ where: { pedido_id: p.id }, orderBy: { tipo: 'asc' }, include: { categoria: true } });
    expect(movs.map((m) => [m.tipo, m.monto.toFixed(2), m.vigente, m.categoria.es_sistema])).toEqual([
      ['INGRESO', '2450.75', true, true],
      ['COSTO_PRODUCCION', '980.10', true, true],
    ]);
    const pedido = await prisma.pedidos.findUnique({ where: { id: p.id } });
    expect(pedido.entregado_en).not.toBeNull();
    expect((await a.c.get('/api/notificaciones')).body.notificaciones[0].mensaje).toMatch(/Entregado/);
  });

  it('dos entregas simultáneas: una gana, la otra recibe 409 y no hay movimientos dobles', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '500', costo_produccion: '200' });
    await avanzarHasta(admin.c, p.id, ['TERMINADO']);

    const respuestas = await Promise.all([1, 2, 3].map(() => admin.c.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'ENTREGADO' })));
    expect(respuestas.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await prisma.movimientos_financieros.count({ where: { pedido_id: p.id } })).toBe(2);
    expect(await prisma.pedido_historial_estados.count({ where: { pedido_id: p.id, estado_nuevo: { clave: 'ENTREGADO' } } })).toBe(1);
  });

  it('la BD rechaza un segundo INGRESO vigente del mismo pedido aunque se salte la API', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '500', costo_produccion: '200' });
    await avanzarHasta(admin.c, p.id, ['TERMINADO', 'ENTREGADO']);
    const original = await prisma.movimientos_financieros.findFirst({ where: { pedido_id: p.id, tipo: 'INGRESO' } });
    const { id, creado_en, ...copia } = original; // eslint-disable-line no-unused-vars
    await expect(prisma.movimientos_financieros.create({ data: copia })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('después de entregar ya no se cambian precios', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '500', costo_produccion: '200' });
    await avanzarHasta(admin.c, p.id, ['TERMINADO', 'ENTREGADO']);
    expect((await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: '900' })).body.error.codigo).toBe('PEDIDO_CERRADO');
  });

  it('valida los montos: sin negativos ni más de dos decimales', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    for (const precio_venta of ['-1', '10.123', 'abc', '12345678901']) {
      expect((await admin.c.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta })).status).toBe(400);
    }
  });
});

describe('archivos', () => {
  it('sube con URL prefirmada, confirma contra S3 y se descarga', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    const res = await a.c.post(`/api/pedidos/${p.id}/archivos`).send({ nombre: 'Arcada superior.stl', tipo_mime: 'model/stl', tamano_bytes: 2048 });
    expect(res.status).toBe(201);
    expect(res.body.subida).toMatchObject({ metodo: 'PUT', url: expect.stringContaining('firma=subida') });
    expect(res.body.subida.expira_en_segundos).toBeLessThan(300);

    const archivo = await prisma.pedido_archivos.findUnique({ where: { id: res.body.archivo.id } });
    expect(archivo.s3_key).toMatch(new RegExp(`^pedidos/${p.id}/[0-9a-f-]{36}\\.stl$`));
    expect((await a.c.get(`/api/pedidos/${p.id}`)).body.pedido.archivos).toHaveLength(0);

    const confirmar = `/api/pedidos/${p.id}/archivos/${archivo.id}/confirmar`;
    expect((await a.c.post(confirmar)).body.error.codigo).toBe('ARCHIVO_NO_SUBIDO');
    s3.tamanos.set(archivo.s3_key, 999);
    expect((await a.c.post(confirmar)).body.error.codigo).toBe('ARCHIVO_DISTINTO');
    s3.tamanos.set(archivo.s3_key, 2048);
    expect((await a.c.post(confirmar)).status).toBe(204);

    expect((await admin.c.get(`/api/pedidos/${p.id}`)).body.pedido.archivos).toHaveLength(1);
    const descarga = await admin.c.get(`/api/pedidos/${p.id}/archivos/${archivo.id}/descarga`);
    expect(descarga.body.url).toContain('firma=descarga');
  });

  it('rechaza tipos no permitidos, extensiones que no cuadran y archivos muy grandes', async () => {
    const { a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    const ruta = `/api/pedidos/${p.id}/archivos`;
    expect((await a.c.post(ruta).send({ nombre: 'virus.exe', tipo_mime: 'application/x-msdownload', tamano_bytes: 10 })).status).toBe(400);
    expect((await a.c.post(ruta).send({ nombre: 'foto.exe', tipo_mime: 'image/png', tamano_bytes: 10 })).status).toBe(400);
    expect((await a.c.post(ruta).send({ nombre: 'grande.pdf', tipo_mime: 'application/pdf', tamano_bytes: 26 * 1048576 })).status).toBe(400);
    expect((await a.c.post(ruta).send({ nombre: '../../etc.pdf', tipo_mime: 'application/pdf', tamano_bytes: 10 })).status).toBe(400);
  });

  it('guarda el comentario de cada archivo y lo muestra en el detalle', async () => {
    const { admin, a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    const ruta = `/api/pedidos/${p.id}/archivos`;
    const conComentario = await a.c.post(ruta).send({ nombre: 'sonrisa.jpg', tipo_mime: 'image/jpeg', tamano_bytes: 300, comentario: '  Color de referencia: los centrales.  ' });
    const sinComentario = await a.c.post(ruta).send({ nombre: 'orden.pdf', tipo_mime: 'application/pdf', tamano_bytes: 40, comentario: '   ' });
    for (const r of [conComentario, sinComentario]) {
      const { s3_key, tamano_bytes } = await prisma.pedido_archivos.findUnique({ where: { id: r.body.archivo.id } });
      s3.tamanos.set(s3_key, tamano_bytes);
      expect((await a.c.post(`${ruta}/${r.body.archivo.id}/confirmar`)).status).toBe(204);
    }
    const { archivos } = (await admin.c.get(`/api/pedidos/${p.id}`)).body.pedido;
    expect(archivos.map((x) => [x.nombre_original, x.comentario])).toEqual([
      ['sonrisa.jpg', 'Color de referencia: los centrales.'],
      ['orden.pdf', null],
    ]);

    const largo = await a.c.post(ruta).send({ nombre: 'b.png', tipo_mime: 'image/png', tamano_bytes: 5, comentario: 'x'.repeat(501) });
    expect(largo.status).toBe(400);
    expect(largo.body.error.detalles.comentario).toBeDefined();
  });

  it('acepta video de referencia con su propio límite de tamaño', async () => {
    const { a, tipo } = await escenario();
    const p = await crearPedido(a.c, tipo);
    const ruta = `/api/pedidos/${p.id}/archivos`;
    const MB = 1048576;
    for (const [nombre, tipo_mime] of [['sonrisa.mp4', 'video/mp4'], ['habla.mov', 'video/quicktime'], ['perfil.webm', 'video/webm']]) {
      expect((await a.c.post(ruta).send({ nombre, tipo_mime, tamano_bytes: 150 * MB })).status).toBe(201);
    }
    // Un video puede pesar más que el límite general, pero no más que el suyo.
    const grande = await a.c.post(ruta).send({ nombre: 'largo.mp4', tipo_mime: 'video/mp4', tamano_bytes: 201 * MB });
    expect(grande.status).toBe(400);
    expect(grande.body.error.detalles.tamano_bytes[0]).toContain('200 MB');
    // Una imagen no hereda el límite de video.
    expect((await a.c.post(ruta).send({ nombre: 'foto.jpg', tipo_mime: 'image/jpeg', tamano_bytes: 30 * MB })).status).toBe(400);
    // La extensión debe cuadrar con el tipo.
    expect((await a.c.post(ruta).send({ nombre: 'video.exe', tipo_mime: 'video/mp4', tamano_bytes: 10 })).status).toBe(400);
  });

  it('solo quien lo subió o un ADMIN lo quita, y no en pedidos cerrados', async () => {
    const { admin, a, tipo } = await escenario();
    const companero = await sesionDe({ rol: 'CONSULTORIO', consultorio_id: a.usuario.consultorio_id });
    const p = await crearPedido(a.c, tipo);
    const { archivo } = (await a.c.post(`/api/pedidos/${p.id}/archivos`).send({ nombre: 'r.pdf', tipo_mime: 'application/pdf', tamano_bytes: 5 })).body;
    expect((await companero.c.delete(`/api/pedidos/${p.id}/archivos/${archivo.id}`)).status).toBe(403);
    expect((await admin.c.delete(`/api/pedidos/${p.id}/archivos/${archivo.id}`)).status).toBe(204);

    await a.c.post(`/api/pedidos/${p.id}/cancelar`).send({ motivo: 'Duplicado' });
    expect((await a.c.post(`/api/pedidos/${p.id}/archivos`).send({ nombre: 'r.pdf', tipo_mime: 'application/pdf', tamano_bytes: 5 })).status).toBe(409);
  });
});

it('un usuario dado de baja deja de recibir avisos', async () => {
  const { admin, a, tipo } = await escenario();
  const inactivo = await crearUsuario({ consultorio_id: a.usuario.consultorio_id, activo: false });
  const p = await crearPedido(a.c, tipo);
  await avanzarHasta(admin.c, p.id, ['EN_DISENO']);
  expect(await prisma.notificaciones.count({ where: { usuario_id: inactivo.id } })).toBe(0);
});

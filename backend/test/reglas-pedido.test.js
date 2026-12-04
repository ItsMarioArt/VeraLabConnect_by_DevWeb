import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db.js';
import { diaLocal, esDiaHabil, esFinDeSemana, feriadoEn, primeraFechaEntrega, sumarDias, sumarDiasHabiles } from '../src/lib/fechas.js';
import { datosPedido, limpiarBD, sesionDe } from './utilidades.js';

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

const tipoLlamado = (nombre) => prisma.tipos_protesis.findUnique({ where: { nombre } });
const PRIMERA = () => primeraFechaEntrega(diaLocal());
const proximoDiaHabil = (fecha) => sumarDiasHabiles(fecha, 1);

async function escenario() {
  const admin = await sesionDe({ rol: 'ADMIN' });
  const a = await sesionDe({ rol: 'CONSULTORIO' });
  const b = await sesionDe({ rol: 'CONSULTORIO' });
  return { admin, a, b, corona: await tipoLlamado('Corona de zirconia'), guarda: await tipoLlamado('Guarda oclusal') };
}

/** Mete `n` pedidos vigentes con entrega en `fecha`, directo en la BD. */
async function llenarDia(fecha, n, { usuario }, tipo, estado = 'RECIBIDO') {
  const { id: estado_id } = await prisma.estados_pedido.findUnique({ where: { clave: estado } });
  await prisma.pedidos.createMany({
    data: Array.from({ length: n }, (_, i) => ({
      consultorio_id: usuario.consultorio_id,
      creado_por_id: usuario.id,
      tipo_protesis_id: tipo.id,
      estado_id,
      paciente: `Relleno ${i}`,
      fecha_entrega_solicitada: new Date(`${fecha}T00:00:00Z`),
    })),
  });
}

describe('días hábiles', () => {
  it('bloquea los tres días hábiles después del ingreso', () => {
    expect(primeraFechaEntrega('2026-11-30')).toBe('2026-12-04'); // lunes → viernes
    expect(primeraFechaEntrega('2026-12-02')).toBe('2026-12-08'); // miércoles → martes
    expect(primeraFechaEntrega('2026-12-04')).toBe('2026-12-10'); // viernes → jueves
    expect(primeraFechaEntrega('2026-12-05')).toBe('2026-12-10'); // sábado → jueves
    expect(primeraFechaEntrega('2026-12-06')).toBe('2026-12-10'); // domingo → jueves
  });

  it('los feriados oficiales no son hábiles ni cuentan entre los días bloqueados', () => {
    expect(['2026-01-01', '2026-02-02', '2026-03-16', '2026-05-01', '2026-09-16', '2026-11-16', '2026-12-25'].map(feriadoEn)).toEqual([
      'Año Nuevo', 'Día de la Constitución', 'Natalicio de Benito Juárez', 'Día del Trabajo', 'Día de la Independencia', 'Día de la Revolución', 'Navidad',
    ]);
    expect(feriadoEn('2027-02-01')).toBe('Día de la Constitución'); // el primer lunes cae en día 1
    expect(feriadoEn('2030-10-01')).toBe('Transmisión del Poder Ejecutivo Federal');
    expect(feriadoEn('2026-10-01')).toBeNull();
    expect(feriadoEn('2026-12-12')).toBeNull(); // tradicional, no oficial
    expect(primeraFechaEntrega('2026-12-21')).toBe('2026-12-28'); // el viernes 25 es Navidad
    expect(primeraFechaEntrega('2026-12-22')).toBe('2026-12-29'); // la Navidad no cuenta como bloqueado
    expect(primeraFechaEntrega('2026-11-11')).toBe('2026-11-18'); // ni el Día de la Revolución
  });

  it('sábado y domingo no son hábiles', () => {
    expect(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'].map(esDiaHabil)).toEqual([true, false, false, true]);
  });
});

describe('color y material según el tipo de trabajo', () => {
  it('un tipo que lleva color exige uno de los diez de la guía', async () => {
    const { a, corona } = await escenario();
    const sinColor = await a.c.post('/api/pedidos').send(datosPedido(corona, { color: null }));
    expect(sinColor.status).toBe(400);
    expect(sinColor.body.error.detalles.color).toBeDefined();
    expect((await a.c.post('/api/pedidos').send(datosPedido(corona, { color: 'Z9' }))).status).toBe(400);
    for (const color of ['A3.5', 'B4', 'C1', 'C4', 'D3', 'D4']) {
      expect((await a.c.post('/api/pedidos').send(datosPedido(corona, { color }))).body.pedido.color).toBe(color);
    }
  });

  it('un tipo sin color guarda el color vacío aunque llegue uno', async () => {
    const { a, guarda } = await escenario();
    const res = await a.c.post('/api/pedidos').send(datosPedido(guarda, { color: 'A2' }));
    expect(res.status).toBe(201);
    expect(res.body.pedido).toMatchObject({ color: null, material: 'Acrílico rígido' });
  });

  it('el material sale de la lista del tipo', async () => {
    const { a, corona } = await escenario();
    expect((await a.c.post('/api/pedidos').send(datosPedido(corona, { material: null }))).body.error.detalles.material).toBeDefined();
    expect((await a.c.post('/api/pedidos').send(datosPedido(corona, { material: 'Acrílico rígido' }))).status).toBe(400);
  });

  it('al cambiar de tipo en la edición, color y material se revisan contra el nuevo tipo', async () => {
    const { a, corona, guarda } = await escenario();
    const p = (await a.c.post('/api/pedidos').send(datosPedido(corona))).body.pedido;
    // El material de la corona no existe para la guarda.
    expect((await a.c.patch(`/api/pedidos/${p.id}`).send({ tipo_protesis_id: guarda.id })).status).toBe(400);
    const res = await a.c.patch(`/api/pedidos/${p.id}`).send({ tipo_protesis_id: guarda.id, material: 'Bilaminado' });
    expect(res.status).toBe(200);
    expect(res.body.pedido).toMatchObject({ tipo_protesis_id: guarda.id, color: null, material: 'Bilaminado' });
  });

  it('las piezas son dientes FDI, sin repetir y en orden', async () => {
    const { a, corona } = await escenario();
    expect((await a.c.post('/api/pedidos').send(datosPedido(corona, { piezas: [21, 11, 11, 48] }))).body.pedido.piezas).toEqual([11, 21, 48]);
    for (const piezas of [[19], [50], [10], ['11']]) {
      expect((await a.c.post('/api/pedidos').send(datosPedido(corona, { piezas }))).status).toBe(400);
    }
  });

  it('el ADMIN configura color y materiales del tipo; cambiar solo el nombre no los borra', async () => {
    const { admin, a, corona } = await escenario();
    const ruta = `/api/tipos-protesis/${corona.id}`;
    await admin.c.patch(ruta).send({ requiere_color: false, materiales: ['Zirconia', 'Zirconia', 'PMMA'] });
    const { tipo } = (await admin.c.patch(ruta).send({ nombre: 'Corona de zirconia monolítica' })).body;
    expect(tipo).toMatchObject({ requiere_color: false, materiales: ['Zirconia', 'PMMA'] });
    const vistos = (await a.c.get('/api/tipos-protesis')).body.tipos.find((t) => t.id === corona.id);
    expect(vistos).toMatchObject({ requiere_color: false, materiales: ['Zirconia', 'PMMA'] });
    expect((await a.c.patch(ruta).send({ materiales: [] })).status).toBe(403);
  });
});

describe('prótesis total', () => {
  it('lleva arcada y no piezas; sin una ni otra se rechaza', async () => {
    const { a, corona } = await escenario();
    const total = await a.c.post('/api/pedidos').send(datosPedido(corona, { piezas: undefined, arcada_total: 'SUPERIOR' }));
    expect(total.status).toBe(201);
    expect(total.body.pedido).toMatchObject({ arcada_total: 'SUPERIOR', piezas: [] });

    const conAmbos = await a.c.post('/api/pedidos').send(datosPedido(corona, { arcada_total: 'AMBAS' }));
    expect(conAmbos.body.pedido).toMatchObject({ arcada_total: 'AMBAS', piezas: [] });

    for (const extra of [{ piezas: [] }, { piezas: undefined }, { piezas: [], arcada_total: null }]) {
      const nada = await a.c.post('/api/pedidos').send(datosPedido(corona, extra));
      expect(nada.status).toBe(400);
      expect(nada.body.error.detalles.piezas).toEqual(['Elige los dientes del trabajo o marca prótesis total.']);
    }
    expect((await a.c.post('/api/pedidos').send(datosPedido(corona, { arcada_total: 'MEDIA' }))).status).toBe(400);
  });

  it('al editar se cambia de dientes a total y de vuelta', async () => {
    const { a, corona } = await escenario();
    const p = (await a.c.post('/api/pedidos').send(datosPedido(corona))).body.pedido;
    const ruta = `/api/pedidos/${p.id}`;
    expect((await a.c.patch(ruta).send({ arcada_total: 'INFERIOR' })).body.pedido).toMatchObject({ arcada_total: 'INFERIOR', piezas: [] });
    expect((await a.c.patch(ruta).send({ paciente: 'Otro nombre' })).body.pedido.arcada_total).toBe('INFERIOR');
    expect((await a.c.patch(ruta).send({ arcada_total: null })).status).toBe(400); // quedaría sin nada
    expect((await a.c.patch(ruta).send({ arcada_total: null, piezas: [36] })).body.pedido).toMatchObject({ arcada_total: null, piezas: [36] });
  });

  it('la BD no admite piezas y arcada a la vez aunque se salte la API', async () => {
    const { a, corona } = await escenario();
    const p = (await a.c.post('/api/pedidos').send(datosPedido(corona))).body.pedido;
    await expect(prisma.pedidos.update({ where: { id: p.id }, data: { arcada_total: 'AMBAS' } })).rejects.toThrow();
  });
});

describe('fecha de entrega', () => {
  it('es obligatoria, en día hábil y después de los días bloqueados', async () => {
    const { a, corona } = await escenario();
    const enviar = (fecha_entrega_solicitada) => a.c.post('/api/pedidos').send(datosPedido(corona, { fecha_entrega_solicitada }));
    expect((await enviar(undefined)).status).toBe(400);
    expect((await enviar(diaLocal())).status).toBe(400);

    const bloqueado = await enviar(proximoDiaHabil(diaLocal()));
    expect(bloqueado.status).toBe(400);
    expect(bloqueado.body.error.detalles.fecha_entrega_solicitada[0]).toContain('La primera fecha de entrega posible es el');

    let finDeSemana = PRIMERA();
    while (esDiaHabil(finDeSemana)) finDeSemana = sumarDias(finDeSemana, 1);
    expect((await enviar(finDeSemana)).body.error.detalles.fecha_entrega_solicitada).toEqual(['No hay entregas en sábado ni domingo.']);

    expect((await enviar(PRIMERA())).status).toBe(201);
  });

  it('un feriado oficial no se puede elegir', async () => {
    const { a, corona } = await escenario();
    // El próximo 25 de diciembre que no caiga en fin de semana y esté después de la primera fecha.
    let anio = Number(PRIMERA().slice(0, 4));
    while (`${anio}-12-25` < PRIMERA() || esFinDeSemana(`${anio}-12-25`)) anio++;
    const res = await a.c.post('/api/pedidos').send(datosPedido(corona, { fecha_entrega_solicitada: `${anio}-12-25` }));
    expect(res.status).toBe(400);
    expect(res.body.error.detalles.fecha_entrega_solicitada[0]).toMatch(/es feriado \(Navidad\)/);
  });

  it('cada día admite 20 entregas; los cancelados no cuentan', async () => {
    const { a, b, corona } = await escenario();
    await llenarDia(PRIMERA(), 20, a, corona);
    const lleno = await b.c.post('/api/pedidos').send(datosPedido(corona));
    expect(lleno.status).toBe(400);
    expect(lleno.body.error.detalles.fecha_entrega_solicitada[0]).toContain('ya está lleno');

    await prisma.pedidos.updateMany({
      where: { paciente: 'Relleno 0' },
      data: { estado_id: (await prisma.estados_pedido.findUnique({ where: { clave: 'CANCELADO' } })).id },
    });
    expect((await b.c.post('/api/pedidos').send(datosPedido(corona))).status).toBe(201);
  });

  it('con pedidos simultáneos por el último lugar, solo uno lo obtiene', async () => {
    const { a, b, corona } = await escenario();
    await llenarDia(PRIMERA(), 19, a, corona);
    const intentos = await Promise.all(Array.from({ length: 5 }, () => b.c.post('/api/pedidos').send(datosPedido(corona))));
    expect(intentos.map((r) => r.status).sort()).toEqual([201, 400, 400, 400, 400]);
    expect(await prisma.pedidos.count({ where: { fecha_entrega_solicitada: new Date(`${PRIMERA()}T00:00:00Z`) } })).toBe(20);
  });

  it('al editar, cambiar a un día lleno se rechaza; conservar la propia fecha no', async () => {
    const { a, corona } = await escenario();
    const dia = PRIMERA();
    const otroDia = proximoDiaHabil(dia);
    const propio = (await a.c.post('/api/pedidos').send(datosPedido(corona))).body.pedido;
    const otro = (await a.c.post('/api/pedidos').send(datosPedido(corona, { fecha_entrega_solicitada: otroDia }))).body.pedido;
    await llenarDia(dia, 19, a, corona); // con el propio, el día queda en 20

    const mismo = await a.c.patch(`/api/pedidos/${propio.id}`).send({ paciente: 'Nombre corregido', fecha_entrega_solicitada: dia });
    expect(mismo.status).toBe(200);
    expect((await a.c.patch(`/api/pedidos/${otro.id}`).send({ fecha_entrega_solicitada: dia })).status).toBe(400);
  });
});

describe('agenda de entregas', () => {
  it('da la primera fecha y los días llenos, sin cuántos ni de quién', async () => {
    const { a, b, corona } = await escenario();
    const dia = PRIMERA();
    await llenarDia(dia, 20, a, corona);
    const desde = diaLocal();
    const hasta = sumarDias(desde, 40);

    expect((await b.c.get('/api/pedidos/agenda').query({ desde, hasta })).body).toMatchObject({ minima: dia, limite_por_dia: 20, llenos: [dia] });
    expect((await b.c.get('/api/pedidos/agenda').query({ desde: '2026-12-01', hasta: '2026-12-31' })).body.feriados).toEqual([{ fecha: '2026-12-25', nombre: 'Navidad' }]);
    expect((await b.c.get('/api/pedidos/agenda').query({ desde: hasta, hasta: desde })).status).toBe(400);
  });

  it('con pedido_id cuenta desde su ingreso y su propio lugar no lo llena; de otro consultorio es 404', async () => {
    const { a, b, corona } = await escenario();
    const dia = PRIMERA();
    const propio = (await a.c.post('/api/pedidos').send(datosPedido(corona))).body.pedido;
    await llenarDia(dia, 19, a, corona);
    const consulta = { desde: diaLocal(), hasta: sumarDias(diaLocal(), 30), pedido_id: propio.id };

    expect((await a.c.get('/api/pedidos/agenda').query(consulta)).body.llenos).toEqual([]);
    expect((await a.c.get('/api/pedidos/agenda').query({ ...consulta, pedido_id: undefined })).body.llenos).toEqual([dia]);
    expect((await b.c.get('/api/pedidos/agenda').query(consulta)).status).toBe(404);
  });
});

describe('límite de archivos por pedido', () => {
  async function subirConfirmado(c, pedidoId, nombre, tipo_mime) {
    const res = await c.post(`/api/pedidos/${pedidoId}/archivos`).send({ nombre, tipo_mime, tamano_bytes: 10 });
    if (res.status !== 201) return res;
    const { s3_key } = await prisma.pedido_archivos.findUnique({ where: { id: res.body.archivo.id } });
    s3.tamanos.set(s3_key, 10);
    return c.post(`/api/pedidos/${pedidoId}/archivos/${res.body.archivo.id}/confirmar`);
  }

  it('cinco imágenes, un video y tres archivos más', async () => {
    const { a, corona } = await escenario();
    const p = (await a.c.post('/api/pedidos').send(datosPedido(corona))).body.pedido;
    for (let i = 1; i <= 5; i++) expect((await subirConfirmado(a.c, p.id, `foto${i}.jpg`, 'image/jpeg')).status).toBe(204);
    const sexta = await subirConfirmado(a.c, p.id, 'foto6.png', 'image/png');
    expect(sexta.status).toBe(409);
    expect(sexta.body.error).toMatchObject({ codigo: 'LIMITE_ARCHIVOS', mensaje: 'Este pedido ya tiene 5 imágenes, el máximo.' });

    expect((await subirConfirmado(a.c, p.id, 'sonrisa.mp4', 'video/mp4')).status).toBe(204);
    expect((await subirConfirmado(a.c, p.id, 'otro.mov', 'video/quicktime')).body.error.mensaje).toBe('Este pedido ya tiene su video; solo se permite uno.');

    for (const [nombre, tipo] of [['rx.dcm', 'application/octet-stream'], ['orden.pdf', 'application/pdf'], ['arcada.stl', 'model/stl']]) {
      expect((await subirConfirmado(a.c, p.id, nombre, tipo)).status).toBe(204);
    }
    expect((await subirConfirmado(a.c, p.id, 'mas.zip', 'application/zip')).status).toBe(409);
  });

  it('quitar un archivo libera su lugar', async () => {
    const { a, corona } = await escenario();
    const p = (await a.c.post('/api/pedidos').send(datosPedido(corona))).body.pedido;
    await subirConfirmado(a.c, p.id, 'a.mp4', 'video/mp4');
    const video = await prisma.pedido_archivos.findFirst({ where: { pedido_id: p.id } });
    expect((await a.c.delete(`/api/pedidos/${p.id}/archivos/${video.id}`)).status).toBe(204);
    expect((await subirConfirmado(a.c, p.id, 'b.mp4', 'video/mp4')).status).toBe(204);
  });

  it('dos videos pedidos a la vez: al confirmar, el segundo se rechaza y queda fuera', async () => {
    const { a, corona } = await escenario();
    const p = (await a.c.post('/api/pedidos').send(datosPedido(corona))).body.pedido;
    const ruta = `/api/pedidos/${p.id}/archivos`;
    const [uno, dos] = await Promise.all(['a.mp4', 'b.mp4'].map((nombre) => a.c.post(ruta).send({ nombre, tipo_mime: 'video/mp4', tamano_bytes: 10 })));
    for (const r of [uno, dos]) {
      const { s3_key } = await prisma.pedido_archivos.findUnique({ where: { id: r.body.archivo.id } });
      s3.tamanos.set(s3_key, 10);
    }
    const confirmaciones = await Promise.all([uno, dos].map((r) => a.c.post(`${ruta}/${r.body.archivo.id}/confirmar`)));
    expect(confirmaciones.map((r) => r.status).sort()).toEqual([204, 409]);
    expect(await prisma.pedido_archivos.count({ where: { pedido_id: p.id, activo: true, confirmado_en: { not: null } } })).toBe(1);
    expect(await prisma.pedido_archivos.count({ where: { pedido_id: p.id, activo: true } })).toBe(1);
  });
});

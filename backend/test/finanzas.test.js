import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { inicioDelDia } from '../src/lib/fechas.js';
import { datosPedido, limpiarBD, sesionDe } from './utilidades.js';

beforeEach(limpiarBD);
afterAll(() => prisma.$disconnect());

const categoria = (nombre) => prisma.categorias_movimiento.findUnique({ where: { nombre } });

/** Pedido entregado con sus dos movimientos, fechados en el día local indicado. */
async function pedidoEntregado(admin, consultorio, { precio, costo, dia }) {
  const tipo = await prisma.tipos_protesis.findFirst();
  const p = (await admin.post('/api/pedidos').send(datosPedido(tipo, { paciente: 'Paciente', consultorio_id: consultorio.id }))).body.pedido;
  await admin.patch(`/api/pedidos/${p.id}/precios`).send({ precio_venta: precio, costo_produccion: costo });
  await admin.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'TERMINADO' });
  expect((await admin.post(`/api/pedidos/${p.id}/estado`).send({ estado: 'ENTREGADO' })).status).toBe(200);
  // Se fija la fecha del movimiento para probar rangos sin depender del día en que corre la prueba.
  await prisma.movimientos_financieros.updateMany({ where: { pedido_id: p.id }, data: { fecha: new Date(inicioDelDia(dia).getTime() + 3600_000) } });
  return p;
}

describe('acceso', () => {
  it.each([
    ['get', '/api/movimientos'],
    ['post', '/api/movimientos'],
    ['post', '/api/movimientos/1/anular'],
    ['get', '/api/dashboard'],
  ])('%s %s es solo para ADMIN', async (metodo, ruta) => {
    const { c } = await sesionDe({ rol: 'CONSULTORIO' });
    expect((await c[metodo](ruta).send({})).status).toBe(403);
  });
});

describe('movimientos manuales', () => {
  it('registra un gasto con su categoría y lo lista', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const renta = await categoria('Renta');
    const res = await c.post('/api/movimientos').send({ tipo: 'GASTO', categoria_id: renta.id, monto: '8000', concepto: 'Renta de noviembre', fecha: '2026-11-05' });
    expect(res.status).toBe(201);
    expect(res.body.movimiento).toMatchObject({ tipo: 'GASTO', monto: '8000.00', vigente: true, categoria: { nombre: 'Renta' } });
    expect(res.body.movimiento.fecha).toBe('2026-11-05T06:00:00.000Z');
    expect((await c.get('/api/movimientos?desde=2026-11-01&hasta=2026-11-30')).body.total).toBe(1);
  });

  it('rechaza categorías de otro tipo, de sistema, COSTO_PRODUCCION manual y montos en cero', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const renta = await categoria('Renta');
    const venta = await categoria('Venta de prótesis');
    const base = { monto: '10', concepto: 'Prueba', fecha: '2026-11-05' };
    expect((await c.post('/api/movimientos').send({ ...base, tipo: 'INGRESO', categoria_id: renta.id })).status).toBe(400);
    expect((await c.post('/api/movimientos').send({ ...base, tipo: 'INGRESO', categoria_id: venta.id })).status).toBe(400);
    expect((await c.post('/api/movimientos').send({ ...base, tipo: 'COSTO_PRODUCCION', categoria_id: venta.id })).status).toBe(400);
    expect((await c.post('/api/movimientos').send({ ...base, tipo: 'GASTO', categoria_id: renta.id, monto: '0' })).status).toBe(400);
  });
});

describe('corregir = anular y crear otro', () => {
  it('anula el ingreso de un pedido y crea su reemplazo vinculado; el original se conserva', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const consultorio = await prisma.consultorios.create({ data: { nombre: 'Norte' } });
    const p = await pedidoEntregado(c, consultorio, { precio: '1000', costo: '400', dia: '2026-11-10' });
    const ingreso = await prisma.movimientos_financieros.findFirst({ where: { pedido_id: p.id, tipo: 'INGRESO' } });

    const res = await c.post(`/api/movimientos/${ingreso.id}/anular`).send({ motivo: 'Se cobró con descuento', reemplazo: { monto: '900' } });
    expect(res.status).toBe(200);
    expect(res.body.anulado).toMatchObject({ id: ingreso.id, vigente: null, motivo_anulacion: 'Se cobró con descuento', monto: '1000.00' });
    expect(res.body.reemplazo).toMatchObject({ tipo: 'INGRESO', pedido_id: p.id, monto: '900.00', reemplaza_a_id: ingreso.id, vigente: true });

    expect(await prisma.movimientos_financieros.count({ where: { pedido_id: p.id } })).toBe(3);
    expect((await c.post(`/api/movimientos/${ingreso.id}/anular`).send({ motivo: 'Otra vez' })).body.error.codigo).toBe('YA_ANULADO');
  });

  it('la lista oculta los anulados salvo que se pidan', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const renta = await categoria('Renta');
    const { movimiento } = (await c.post('/api/movimientos').send({ tipo: 'GASTO', categoria_id: renta.id, monto: '50', concepto: 'Error', fecha: '2026-11-05' })).body;
    await c.post(`/api/movimientos/${movimiento.id}/anular`).send({ motivo: 'Capturado por error' });
    const q = 'desde=2026-11-01&hasta=2026-11-30';
    expect((await c.get(`/api/movimientos?${q}`)).body.total).toBe(0);
    expect((await c.get(`/api/movimientos?${q}&incluir_anulados=true`)).body.total).toBe(1);
  });
});

describe('dashboard', () => {
  it('suma solo movimientos vigentes del rango, con utilidad, meses, categorías y consultorios', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const norte = await prisma.consultorios.create({ data: { nombre: 'Norte' } });
    const sur = await prisma.consultorios.create({ data: { nombre: 'Sur' } });
    await pedidoEntregado(c, norte, { precio: '1000.10', costo: '400.05', dia: '2026-10-31' });
    const p2 = await pedidoEntregado(c, sur, { precio: '2000.20', costo: '700', dia: '2026-11-01' });
    await pedidoEntregado(c, norte, { precio: '999', costo: '1', dia: '2026-12-01' }); // fuera del rango

    const materiales = await categoria('Materiales');
    await c.post('/api/movimientos').send({ tipo: 'GASTO', categoria_id: materiales.id, monto: '100.01', concepto: 'Yeso', fecha: '2026-11-15' });
    const error = (await c.post('/api/movimientos').send({ tipo: 'GASTO', categoria_id: materiales.id, monto: '5000', concepto: 'Error', fecha: '2026-11-15' })).body.movimiento;
    await c.post(`/api/movimientos/${error.id}/anular`).send({ motivo: 'Duplicado' });

    // El pedido 2 se corrige: su ingreso pasa de 2000.20 a 1800.
    const ingreso2 = await prisma.movimientos_financieros.findFirst({ where: { pedido_id: p2.id, tipo: 'INGRESO' } });
    await c.post(`/api/movimientos/${ingreso2.id}/anular`).send({ motivo: 'Descuento', reemplazo: { monto: '1800' } });

    const d = (await c.get('/api/dashboard?desde=2026-10-01&hasta=2026-11-30')).body;
    expect(d.totales).toEqual({ ingresos: '2800.10', costos: '1100.05', gastos: '100.01', utilidad: '1600.04' });
    expect(d.por_mes).toEqual([
      { mes: '2026-10', ingresos: '1000.10', costos: '400.05', gastos: '0.00' },
      { mes: '2026-11', ingresos: '1800.00', costos: '700.00', gastos: '100.01' },
    ]);
    expect(d.por_categoria.find((x) => x.nombre === 'Materiales').total).toBe('100.01');
    expect(d.por_consultorio).toEqual([
      { consultorio_id: sur.id, nombre: 'Sur', ingresos: '1800.00', pedidos: 1 },
      { consultorio_id: norte.id, nombre: 'Norte', ingresos: '1000.10', pedidos: 1 },
    ]);
    expect(d.pedidos.por_estado.find((e) => e.clave === 'ENTREGADO').total).toBe(3);
  });

  it('agrupa por el día de México, no por el de UTC', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    const otros = await categoria('Otros ingresos');
    const { movimiento } = (await c.post('/api/movimientos').send({ tipo: 'INGRESO', categoria_id: otros.id, monto: '10', concepto: 'Noche', fecha: '2026-11-30' })).body;
    // 30 de noviembre a las 23:30 en México es 1 de diciembre a las 05:30 UTC: cuenta en noviembre.
    await prisma.movimientos_financieros.update({ where: { id: movimiento.id }, data: { fecha: new Date('2026-12-01T05:30:00Z') } });
    const nov = (await c.get('/api/dashboard?desde=2026-11-01&hasta=2026-11-30')).body;
    expect(nov.totales.ingresos).toBe('10.00');
    expect(nov.por_mes.map((m) => m.mes)).toEqual(['2026-11']);
    expect((await c.get('/api/dashboard?desde=2026-12-01&hasta=2026-12-31')).body.totales.ingresos).toBe('0.00');
  });

  it('valida el rango', async () => {
    const { c } = await sesionDe({ rol: 'ADMIN' });
    expect((await c.get('/api/dashboard?desde=2026-12-01&hasta=2026-11-01')).status).toBe(400);
    expect((await c.get('/api/dashboard?desde=ayer')).status).toBe(400);
  });
});

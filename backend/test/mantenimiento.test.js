import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db.js';
import { limpiar } from '../src/mantenimiento.js';
import { datosPedido, limpiarBD, sesionDe } from './utilidades.js';

const s3 = vi.hoisted(() => ({ borrados: [], fallar: new Set() }));
vi.mock('../src/lib/almacenamiento.js', () => ({
  urlSubida: vi.fn(async (key) => `https://s3.test/${key}`),
  urlDescarga: vi.fn(async (key) => `https://s3.test/${key}`),
  tamanoObjeto: vi.fn(async () => null),
  borrarObjeto: vi.fn(async (key) => {
    if (s3.fallar.has(key)) throw new Error('S3 no responde');
    s3.borrados.push(key);
  }),
}));

beforeEach(async () => {
  s3.borrados.length = 0;
  s3.fallar.clear();
  await limpiarBD();
});
afterAll(() => prisma.$disconnect());

const HORA = 3_600_000;
const haceHoras = (h) => new Date(Date.now() - h * HORA);

describe('limpieza diaria', () => {
  it('borra sesiones vencidas, cerradas o inactivas y deja las vigentes', async () => {
    const { usuario } = await sesionDe({ rol: 'ADMIN' }); // su sesión es vigente
    const base = { usuario_id: usuario.id, ultimo_uso: new Date(), expira_en: new Date(Date.now() + HORA) };
    await prisma.sesiones.createMany({
      data: [
        { ...base, token_hash: 'a'.repeat(64), expira_en: haceHoras(1) },
        { ...base, token_hash: 'b'.repeat(64), revocada_en: haceHoras(1) },
        { ...base, token_hash: 'c'.repeat(64), ultimo_uso: haceHoras(5) },
      ],
    });
    expect(await limpiar()).toMatchObject({ sesiones: 3 });
    expect(await prisma.sesiones.count()).toBe(1);
  });

  it('descarta subidas sin confirmar de más de un día; no toca las recientes, confirmadas ni quitadas', async () => {
    const a = await sesionDe({ rol: 'CONSULTORIO' });
    const tipo = await prisma.tipos_protesis.findUnique({ where: { nombre: 'Corona de zirconia' } });
    const p = (await a.c.post('/api/pedidos').send(datosPedido(tipo))).body.pedido;
    const archivo = (nombre, extra) => ({
      pedido_id: p.id, subido_por_id: a.usuario.id, nombre_original: nombre, s3_key: `pedidos/${p.id}/${nombre}`,
      tipo_mime: 'image/png', tamano_bytes: 10, ...extra,
    });
    await prisma.pedido_archivos.createMany({
      data: [
        archivo('abandonado.png', { creado_en: haceHoras(30) }),
        archivo('falla.png', { creado_en: haceHoras(30) }),
        archivo('reciente.png', { creado_en: haceHoras(2) }),
        archivo('confirmado.png', { creado_en: haceHoras(30), confirmado_en: haceHoras(30) }),
        archivo('quitado.png', { creado_en: haceHoras(30), activo: false }),
      ],
    });
    s3.fallar.add(`pedidos/${p.id}/falla.png`);

    expect(await limpiar()).toMatchObject({ archivos: 1 });
    expect(s3.borrados).toEqual([`pedidos/${p.id}/abandonado.png`]);
    const activos = (await prisma.pedido_archivos.findMany({ where: { activo: true }, orderBy: { id: 'asc' } })).map((x) => x.nombre_original);
    // El que falló sigue activo para reintentarse mañana.
    expect(activos).toEqual(['falla.png', 'reciente.png', 'confirmado.png']);
  });
});

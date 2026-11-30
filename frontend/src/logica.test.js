import { describe, expect, it } from 'vitest';
import { pasoAlcanzado } from './componentes/GuiaEstados.jsx';
import { dinero, fechaSolo } from './formato.js';
import { motivoRechazo, repartirPorLimite, tipoDe } from './componentes/subida.js';
import { diaDeLaSemana, diasDelMes, motivoBloqueo, sumarMeses } from './componentes/CalendarioEntrega.jsx';

describe('formato', () => {
  it('muestra pesos mexicanos a partir del texto exacto de la API', () => {
    expect(dinero('2450.5')).toBe('$2,450.50');
    expect(dinero(null)).toBe('—');
  });

  it('una fecha sin hora no cambia de día al mostrarse en México', () => {
    // La API manda 2026-12-10 como medianoche UTC; en México sería el 9 si se convirtiera.
    expect(fechaSolo('2026-12-10T00:00:00.000Z')).toMatch(/^10 dic/);
  });
});

describe('guía de estados', () => {
  const h = (...claves) => claves.map((clave) => ({ estado_nuevo: { clave } }));
  it('avanza según el estado actual', () => {
    expect(pasoAlcanzado('RECIBIDO')).toBe(0);
    expect(pasoAlcanzado('ENTREGADO')).toBe(4);
  });
  it('un cancelado conserva el último paso que alcanzó', () => {
    expect(pasoAlcanzado('CANCELADO', h('RECIBIDO', 'CANCELADO'))).toBe(0);
  });
});

describe('archivos antes de subir', () => {
  const MB = 1048576;
  const archivo = (name, size) => ({ name, size });
  it('decide el tipo por la extensión, sin importar mayúsculas', () => {
    expect(tipoDe(archivo('Sonrisa.MOV', 1))).toBe('video/quicktime');
    expect(tipoDe(archivo('arcada.stl', 1))).toBe('model/stl');
    expect(tipoDe(archivo('instalador.exe', 1))).toBeNull();
  });
  it('los videos tienen un límite mayor que el resto', () => {
    expect(motivoRechazo(archivo('habla.mp4', 150 * MB))).toBeNull();
    expect(motivoRechazo(archivo('habla.mp4', 201 * MB))).toBe('pesa más de 200 MB');
    expect(motivoRechazo(archivo('foto.jpg', 26 * MB))).toBe('pesa más de 25 MB');
  });
  it('rechaza tipos desconocidos, archivos sin extensión y vacíos', () => {
    expect(motivoRechazo(archivo('x.exe', 10))).toBe('no se aceptan archivos .exe');
    expect(motivoRechazo(archivo('LEEME', 10))).toBe('no tiene extensión');
    expect(motivoRechazo(archivo('foto.png', 0))).toBe('está vacío');
  });
});

describe('calendario de entrega', () => {
  it('arma el mes y sabe qué día de la semana es cada fecha', () => {
    expect(diasDelMes('2026-02')).toHaveLength(28);
    expect(diasDelMes('2026-12').at(-1)).toBe('2026-12-31');
    expect(diaDeLaSemana('2026-11-30')).toBe(0); // lunes
    expect(diaDeLaSemana('2026-12-06')).toBe(6); // domingo
    expect(sumarMeses('2026-12', 1)).toBe('2027-01');
    expect(sumarMeses('2027-01', -1)).toBe('2026-12');
  });
  it('bloquea fines de semana, días antes de la primera fecha y días llenos', () => {
    const agenda = { minima: '2026-12-04', llenos: ['2026-12-08'] };
    expect(motivoBloqueo('2026-12-03', agenda)).toBe('antes de la primera fecha posible');
    expect(motivoBloqueo('2026-12-04', agenda)).toBeNull();
    expect(motivoBloqueo('2026-12-05', agenda)).toBe('sin entregas en fin de semana');
    expect(motivoBloqueo('2026-12-08', agenda)).toBe('sin cupo');
    expect(motivoBloqueo('2026-12-09', { minima: undefined, llenos: [] })).not.toBeNull(); // sin agenda todavía
    expect(motivoBloqueo('2026-12-25', { ...agenda, feriados: [{ fecha: '2026-12-25', nombre: 'Navidad' }] })).toBe('feriado: Navidad');
  });
});

describe('límite de archivos por pedido', () => {
  const f = (name) => ({ name, size: 10 });
  it('cuenta los que ya tiene el pedido y los ya elegidos', () => {
    const { caben, sobran } = repartirPorLimite([f('a.jpg'), f('b.jpg'), f('c.mp4'), f('d.pdf')], ['image/png', 'image/png', 'image/png', 'image/png', 'video/mp4']);
    expect(caben.map((a) => a.name)).toEqual(['a.jpg', 'd.pdf']);
    expect(sobran.map((s) => [s.archivo.name, s.motivo])).toEqual([
      ['b.jpg', 'ya hay 5 imágenes, el máximo'],
      ['c.mp4', 'solo se permite un video por pedido'],
    ]);
  });
  it('radiografías, escaneos y PDF comparten el límite de tres', () => {
    const { caben, sobran } = repartirPorLimite([f('rx.dcm'), f('arcada.stl'), f('orden.pdf'), f('extra.zip')], []);
    expect(caben).toHaveLength(3);
    expect(sobran[0].archivo.name).toBe('extra.zip');
  });
});

import { describe, expect, it } from 'vitest';
import { pasoAlcanzado } from './componentes/GuiaEstados.jsx';
import { dinero, fechaSolo } from './formato.js';
import { motivoRechazo, tipoDe } from './componentes/subida.js';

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

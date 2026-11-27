import { describe, expect, it } from 'vitest';
import { pasoAlcanzado } from './componentes/GuiaEstados.jsx';
import { dinero, fechaSolo } from './formato.js';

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

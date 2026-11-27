import { z } from 'zod';

// Montos como texto ("1250.50") para no pasar nunca por float. Se acepta número por
// comodidad, pero se convierte a texto antes de validar.
export const monto = z
  .union([z.string().trim(), z.number()])
  .transform(String)
  .pipe(z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Monto inválido: hasta 10 enteros y 2 decimales.'));

export const montoPositivo = monto.refine((v) => Number(v) > 0, 'Debe ser mayor que cero.');

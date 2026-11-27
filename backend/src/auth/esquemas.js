import { z } from 'zod';

export const email = z.string().trim().toLowerCase().pipe(z.email().max(190));

// 10 caracteres mínimo; sin reglas de composición (NIST 800-63B). Máximo para no
// regalar trabajo a Argon2 con entradas enormes.
export const contrasenaNueva = z
  .string()
  .min(10, 'Debe tener al menos 10 caracteres.')
  .max(128, 'Debe tener como máximo 128 caracteres.');

export const esquemaLogin = z.object({
  email: z.string().trim().toLowerCase().max(190),
  contrasena: z.string().min(1).max(128),
});

export const esquemaCambio = z.object({
  actual: z.string().min(1).max(128),
  nueva: contrasenaNueva,
});

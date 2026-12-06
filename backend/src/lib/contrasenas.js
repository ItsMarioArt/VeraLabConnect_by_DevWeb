import { randomInt } from 'node:crypto';
import argon2 from 'argon2';

// Parámetros mínimos recomendados por OWASP para Argon2id.
const OPCIONES = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashContrasena = (texto) => argon2.hash(texto, OPCIONES);

export async function verificarContrasena(hash, texto) {
  try {
    return await argon2.verify(hash, texto);
  } catch {
    return false;
  }
}

// Hash de una contraseña que nadie conoce: se verifica contra él cuando el correo no
// existe, para que esa respuesta tarde lo mismo que la de una contraseña incorrecta.
export const HASH_SEÑUELO = await hashContrasena(`señuelo-${randomInt(1e9)}`);

// Sin caracteres confusos (0/O, 1/l/I) porque el ADMIN la dicta o la copia a mano.
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

export function generarContrasenaTemporal(largo = 12) {
  let s = '';
  for (let i = 0; i < largo; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return s;
}

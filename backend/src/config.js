import { existsSync } from 'node:fs';
import { z } from 'zod';

// Node 24 lee .env sin dependencias extra. En producción las variables vienen del entorno.
if (process.env.NODE_ENV !== 'test' && existsSync('.env')) process.loadEnvFile('.env');

const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_ORIGIN: z.url(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url().startsWith('mysql://'),
  DB_POOL_SIZE: z.coerce.number().int().positive().default(5),
  // Nginx está delante: se confía en un salto de proxy para leer la IP real.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  SESION_INACTIVIDAD_MIN: z.coerce.number().int().positive().default(120),
  SESION_MAX_HORAS: z.coerce.number().int().positive().default(12),
  AWS_REGION: z.string().default(''),
  S3_BUCKET: z.string().default(''),
  S3_URL_EXPIRES_SECONDS: z.coerce.number().int().positive().max(299).default(120),
  // Pedidos que se pueden entregar en un mismo día (sin contar los cancelados).
  ENTREGAS_POR_DIA: z.coerce.number().int().positive().default(20),
  ARCHIVO_MAX_MB: z.coerce.number().int().positive().default(25),
  // Los videos de referencia pesan más que un escaneo o una foto.
  VIDEO_MAX_MB: z.coerce.number().int().positive().default(200),
  // Solo en desarrollo: apunta el SDK al S3 local (scripts/s3-local.js). El SDK lo lee solo.
  AWS_ENDPOINT_URL_S3: z.string().optional(),
}).refine((c) => !(c.NODE_ENV === 'production' && c.AWS_ENDPOINT_URL_S3), {
  message: 'AWS_ENDPOINT_URL_S3 es solo para desarrollo; en producción se usa el S3 real.',
  path: ['AWS_ENDPOINT_URL_S3'],
});

const resultado = esquema.safeParse(process.env);
if (!resultado.success) {
  console.error('Configuración inválida:\n' + z.prettifyError(resultado.error));
  process.exit(1);
}

export const config = Object.freeze({
  ...resultado.data,
  esProduccion: resultado.data.NODE_ENV === 'production',
});

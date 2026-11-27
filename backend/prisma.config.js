import { existsSync } from 'node:fs';
import { defineConfig, env } from 'prisma/config';

// Node 24 lee .env sin dependencias extra. En producción las variables vienen del entorno.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node prisma/seed.js',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});

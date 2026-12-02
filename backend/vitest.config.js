import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');
const url = process.env.TEST_DATABASE_URL ?? '';
// Las pruebas borran la base: solo se aceptan bases cuyo nombre termina en _test.
if (!/^mysql:\/\/.+\/[\w-]+_test$/.test(url)) {
  throw new Error('TEST_DATABASE_URL debe apuntar a una base MySQL cuyo nombre termine en _test.');
}

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    globalSetup: ['test/preparar-bd.js'],
    // Todas las pruebas comparten una base, así que los archivos corren uno tras otro.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: url,
      TEST_DATABASE_URL: url,
      APP_ORIGIN: 'http://localhost:5173',
      LOG_LEVEL: 'silent',
      // Las pruebas simulan el almacenamiento; nunca usan el S3 local ni uno real del .env.
      S3_BUCKET: '',
      AWS_ENDPOINT_URL_S3: '',
    },
  },
});

import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Usa la base _e2e del backend (E2E_DATABASE_URL en backend/.env) y puertos propios,
// para no tocar la base ni los servidores de desarrollo.
if (existsSync('../backend/.env')) process.loadEnvFile('../backend/.env');
const BD = process.env.E2E_DATABASE_URL;
if (!BD?.endsWith('_e2e')) throw new Error('Define E2E_DATABASE_URL (base terminada en _e2e) en backend/.env.');

const API = 3100;
const WEB = 5174;
const ORIGEN = `http://localhost:${WEB}`;
const PRODUCCION = process.env.E2E_PRODUCCION === '1';
const S3 = 4570; // distinto del S3 local de desarrollo (4569)
// El backend firma URLs contra el S3 falso; con un host IP el SDK usa estilo ruta.
const S3_LOCAL = {
  S3_BUCKET: 'veralab-e2e',
  AWS_REGION: 'us-east-1',
  AWS_ACCESS_KEY_ID: 'e2e',
  AWS_SECRET_ACCESS_KEY: 'e2e',
  AWS_ENDPOINT_URL_S3: `http://127.0.0.1:${S3}`,
};

/** La CSP de deploy/nginx/cabeceras.conf, con el S3 local en lugar del bucket real. */
function cspDeNginx() {
  const conf = readFileSync('../deploy/nginx/cabeceras.conf', 'utf8');
  const csp = conf.match(/Content-Security-Policy "([^"]+)"/)[1];
  return csp.replace('S3_ORIGEN', `http://127.0.0.1:${S3}`);
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  globalSetup: './e2e/preparar.js',
  use: { baseURL: ORIGEN, locale: 'es-MX', timezoneId: 'America/Mexico_City', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // El mismo S3 local de desarrollo, con una carpeta temporal para cada corrida.
      command: 'node scripts/s3-local.js',
      cwd: '../backend',
      url: `http://127.0.0.1:${S3}/salud`,
      env: { PUERTO_S3: String(S3), S3_LOCAL_DIR: mkdtempSync(path.join(tmpdir(), 'veralab-e2e-s3-')) },
      reuseExistingServer: false,
    },
    {
      command: 'node src/server.js',
      cwd: '../backend',
      url: `http://127.0.0.1:${API}/api/salud`,
      env: { DATABASE_URL: BD, PORT: String(API), APP_ORIGIN: ORIGEN, LOG_LEVEL: 'warn', NODE_ENV: 'development', ...S3_LOCAL },
      reuseExistingServer: false,
    },
    {
      // Normal: servidor de desarrollo. --bypass-lock: Vite 8 no arranca si ya corre el
      // servidor de desarrollo del proyecto (5173).
      // E2E_PRODUCCION=1: compila y sirve el build con la misma CSP que Nginx.
      command: PRODUCCION
        ? `npx vite build && npx vite preview --port ${WEB} --strictPort`
        : `npx vite --port ${WEB} --strictPort --bypass-lock`,
      url: ORIGEN,
      env: { VITE_PROXY_API: `http://127.0.0.1:${API}`, ...(PRODUCCION ? { CSP_PRUEBA: cspDeNginx() } : {}) },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});

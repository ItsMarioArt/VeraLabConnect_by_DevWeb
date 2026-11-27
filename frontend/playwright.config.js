import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Usa la base _e2e del backend (E2E_DATABASE_URL en backend/.env) y puertos propios,
// para no tocar la base ni los servidores de desarrollo.
if (existsSync('../backend/.env')) process.loadEnvFile('../backend/.env');
const BD = process.env.E2E_DATABASE_URL;
if (!BD?.endsWith('_e2e')) throw new Error('Define E2E_DATABASE_URL (base terminada en _e2e) en backend/.env.');

const API = 3100;
const WEB = 5174;
const ORIGEN = `http://localhost:${WEB}`;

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
      command: 'node src/server.js',
      cwd: '../backend',
      url: `http://127.0.0.1:${API}/api/salud`,
      env: { DATABASE_URL: BD, PORT: String(API), APP_ORIGIN: ORIGEN, LOG_LEVEL: 'warn', NODE_ENV: 'development' },
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port ${WEB} --strictPort`,
      url: ORIGEN,
      env: { VITE_PROXY_API: `http://127.0.0.1:${API}` },
      reuseExistingServer: false,
    },
  ],
});

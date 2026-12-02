import { defineConfig, devices } from '@playwright/test';

// Capturas de pantalla para los manuales de usuario (docs/manuales/img).
// Usa los servidores de desarrollo ya encendidos (npm run dev en backend y frontend) y los
// datos de demostración (npm run db:demo). No guarda cambios: solo llena y abre pantallas.
// Uso: npm run capturas:manual
export default defineConfig({
  testDir: 'manual',
  workers: 1,
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5173', locale: 'es-MX', timezoneId: 'America/Mexico_City', viewport: { width: 1280, height: 800 } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
});

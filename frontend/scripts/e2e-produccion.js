// Recorrido e2e contra el build de producción servido con la CSP de Nginx.
// Uso: npm run test:e2e:produccion   (variable de entorno sin depender del sistema operativo)
import { spawnSync } from 'node:child_process';

const r = spawnSync('npx', ['playwright', 'test', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, E2E_PRODUCCION: '1' },
});
process.exit(r.status ?? 1);

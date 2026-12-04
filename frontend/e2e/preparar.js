import { execFileSync } from 'node:child_process';

// Reinicia la base _e2e antes de correr las pruebas.
export default function () {
  execFileSync(process.execPath, ['scripts/preparar-e2e.js'], {
    cwd: '../backend',
    env: { ...process.env, DATABASE_URL: process.env.E2E_DATABASE_URL },
    stdio: 'inherit',
  });
}

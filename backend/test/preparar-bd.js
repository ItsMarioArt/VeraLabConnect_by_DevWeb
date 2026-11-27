import { execFileSync } from 'node:child_process';

// Aplica las migraciones a la base de pruebas antes de correr cualquier archivo.
export default function () {
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
    stdio: 'pipe',
  });
}

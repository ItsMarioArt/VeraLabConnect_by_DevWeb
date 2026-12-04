# Backend

API de VeraLab Connect: Node.js 24, Express 5, Prisma 7 sobre MySQL 8, Zod, helmet,
express-rate-limit y pino. Pruebas con Vitest y Supertest.

## Puesta en marcha (Windows, desarrollo)

1. `npm install` (también genera el cliente de Prisma en `src/generated/`, que no se versiona).
2. Base local: `./scripts/mysql-dev.ps1 init` crea una instancia MySQL aparte en
   `127.0.0.1:3308`, con las bases `veralab_dev`, `veralab_test` y el usuario `veralab`.
   Usa los binarios de MySQL 8.0 ya instalados y no toca otros servidores.
   Después de reiniciar el equipo: `./scripts/mysql-dev.ps1 start`.
3. Copia `.env.example` a `.env` y llénalo. `init` imprime la `DATABASE_URL`;
   `TEST_DATABASE_URL` es la misma con `veralab_test`.
4. `npm run db:migrate` y `npm run db:seed`. La siembra imprime **una sola vez** la
   contraseña temporal del primer ADMIN (`admin@veralab.local` o `SEED_ADMIN_EMAIL`).
5. `npm run dev` levanta la API en `http://127.0.0.1:3000`.

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` / `npm start` | API con recarga / API normal |
| `npm test` | Pruebas contra `TEST_DATABASE_URL` (se borra en cada prueba; debe terminar en `_test`) |
| `npm run db:migrate` | Crea y aplica migraciones en desarrollo |
| `npm run db:deploy` | Aplica migraciones en producción |
| `npm run db:seed` | Catálogos y primer ADMIN (idempotente) |
| `npm run db:demo` | Datos de demostración: 3 consultorios, 18 pedidos, 3 meses de movimientos (solo bases `*_dev`) |
| `npm run s3:local` | S3 local en `127.0.0.1:4569` que guarda en disco (ver `.env.example`) |
| `npm run limpieza` | Borra sesiones vencidas y descarta subidas abandonadas (en el servidor, con cron) |

`npm test` pasa por `scripts/vitest.js`: en Windows, si la terminal abre la carpeta como
`c:\...`, Vitest carga dos copias de sí mismo y falla con "failed to find the runner".

## Estructura

```
src/
  app.js, server.js, config.js, db.js, logger.js
  auth/            login, sesiones opacas, middlewares de autorización
  admin/           consultorios, usuarios, catálogos (solo ADMIN)
  pedidos/         pedidos, estados (con FOR UPDATE), archivos en S3
  finanzas/        movimientos y dashboard
  notificaciones/
  lib/             errores, auditoría, dinero, fechas, almacenamiento S3
prisma/            schema.prisma, migraciones, seed.js
test/              una suite por módulo, con pruebas de acceso cruzado
```

## Decisiones

- Prisma 7 con el adaptador `@prisma/adapter-mariadb` (el que usa Prisma 7 para MySQL).
  El cliente se genera como TypeScript y Node 24 lo carga sin compilar.
- La conexión fija `time_zone = '+00:00'`: todo se guarda en UTC.
- `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner` para S3 y URLs prefirmadas; `argon2` para Argon2id.
- Más detalles en [docs/modelo-datos.md](../docs/modelo-datos.md) y [docs/progreso.md](../docs/progreso.md).

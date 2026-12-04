# Backend

API de VeraLab Connect: Node.js, Express 5, Prisma, MySQL 8, Zod, helmet,
express-rate-limit y pino. Pruebas con Vitest y Supertest.

## Requisitos
- Node.js 24 LTS (24.11 o superior)
- MySQL 8

## Instalación
1. `npm install`
2. Copia `.env.example` a `.env` y completa los valores. `.env` no se sube al repositorio.

Por ahora solo está la estructura base. `npm test` ejecuta Vitest.

## Notas sobre dependencias
- Prisma se mantiene en la versión 7. Al crear este archivo, `latest` del paquete
  `prisma` apuntaba a una versión preliminar de la 8.
- `@prisma/adapter-mariadb` es el adaptador previsto para conectar Prisma 7 con MySQL.
- `@aws-sdk/client-s3` y `@aws-sdk/s3-request-presigner` se usan para S3 y sus URLs prefirmadas.
- `argon2` se usa para el hash de contraseñas con Argon2id.

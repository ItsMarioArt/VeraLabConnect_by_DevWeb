import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from './generated/prisma/client.ts';
import { config } from './config.js';

const url = new URL(config.DATABASE_URL);
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);

const adapter = new PrismaMariaDb({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: url.pathname.slice(1),
  connectionLimit: config.DB_POOL_SIZE,
  // Las fechas se guardan en UTC, también las que calcula MySQL.
  initSql: "SET time_zone = '+00:00'",
  // Tras reiniciar MySQL, caching_sha2_password pide la clave pública del servidor en la
  // primera conexión sin TLS; sin esto la app no conecta hasta que otro cliente entre.
  // Solo en loopback: por red, recuperar la clave permitiría suplantar al servidor.
  allowPublicKeyRetrieval: local,
});

export const prisma = new PrismaClient({ adapter });

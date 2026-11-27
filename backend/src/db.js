import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from './generated/prisma/client.ts';
import { config } from './config.js';

const url = new URL(config.DATABASE_URL);

const adapter = new PrismaMariaDb({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: url.pathname.slice(1),
  connectionLimit: config.DB_POOL_SIZE,
  // Las fechas se guardan en UTC, también las que calcula MySQL.
  initSql: "SET time_zone = '+00:00'",
});

export const prisma = new PrismaClient({ adapter });

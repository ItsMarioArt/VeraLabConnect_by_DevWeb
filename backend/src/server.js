import { crearApp } from './app.js';
import { config } from './config.js';
import { prisma } from './db.js';
import { logger } from './logger.js';

const servidor = crearApp().listen(config.PORT, config.HOST, () => {
  logger.info(`API escuchando en http://${config.HOST}:${config.PORT}`);
});

async function apagar(senal) {
  logger.info({ senal }, 'Apagando');
  servidor.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', apagar);
process.on('SIGINT', apagar);

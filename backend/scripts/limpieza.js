// Limpieza diaria: sesiones vencidas y subidas abandonadas. Ver src/mantenimiento.js.
// Uso: npm run limpieza   (en el servidor, con cron; ver docs/despliegue-aws.md)
import { prisma } from '../src/db.js';
import { logger } from '../src/logger.js';
import { limpiar } from '../src/mantenimiento.js';

try {
  const r = await limpiar();
  logger.info(r, 'limpieza terminada');
} finally {
  await prisma.$disconnect();
}

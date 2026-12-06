// Limpieza periódica (scripts/limpieza.js, una vez al día con cron en el servidor).
import { config } from './config.js';
import { prisma } from './db.js';
import { borrarObjeto } from './lib/almacenamiento.js';
import { logger } from './logger.js';

const HORA = 3_600_000;
// Una subida que no se confirmó en un día ya no se va a confirmar.
export const ABANDONO_SUBIDA_HORAS = 24;

/**
 * Borra sesiones que ya no sirven (vencidas, cerradas o inactivas) y descarta las subidas
 * abandonadas: quita el objeto de S3 y marca el registro como inactivo. Los archivos quitados
 * por un usuario no se tocan: conservan su objeto para la auditoría.
 */
export async function limpiar(ahora = new Date()) {
  const inactividad = new Date(ahora.getTime() - config.SESION_INACTIVIDAD_MIN * 60_000);
  const { count: sesiones } = await prisma.sesiones.deleteMany({
    where: { OR: [{ expira_en: { lt: ahora } }, { revocada_en: { not: null } }, { ultimo_uso: { lt: inactividad } }] },
  });

  const abandonados = await prisma.pedido_archivos.findMany({
    where: { activo: true, confirmado_en: null, creado_en: { lt: new Date(ahora.getTime() - ABANDONO_SUBIDA_HORAS * HORA) } },
    select: { id: true, s3_key: true },
  });
  let archivos = 0;
  for (const a of abandonados) {
    try {
      await borrarObjeto(a.s3_key);
      await prisma.pedido_archivos.update({ where: { id: a.id }, data: { activo: false } });
      archivos++;
    } catch (e) {
      // Uno que falle no detiene a los demás; se reintenta en la siguiente corrida.
      logger.warn({ err: e, archivo: a.id }, 'no se pudo descartar una subida abandonada');
    }
  }
  return { sesiones, archivos };
}

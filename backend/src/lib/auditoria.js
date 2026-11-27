import { prisma } from '../db.js';

/** Registra un evento. Nunca guardar contraseñas ni tokens en `detalle`. */
export function auditar(req, accion, { usuario_id, entidad, entidad_id, detalle } = {}, db = prisma) {
  return db.auditoria_eventos.create({
    data: {
      accion,
      usuario_id: usuario_id ?? req?.usuario?.id ?? null,
      entidad: entidad ?? null,
      entidad_id: entidad_id ?? null,
      detalle: detalle ?? undefined,
      ip: req?.ip?.slice(0, 45) ?? null,
    },
  });
}

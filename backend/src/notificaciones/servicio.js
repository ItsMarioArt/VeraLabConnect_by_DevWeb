const recortar = (s) => (s.length > 255 ? s.slice(0, 252) + '...' : s);

/** Avisa a todos los usuarios activos de un consultorio (salvo a quien hizo el cambio). */
export async function notificarConsultorio(tx, consultorio_id, { pedido_id, tipo, mensaje, excepto }) {
  const usuarios = await tx.usuarios.findMany({ where: { consultorio_id, activo: true, id: { not: excepto } }, select: { id: true } });
  if (usuarios.length) {
    await tx.notificaciones.createMany({ data: usuarios.map((u) => ({ usuario_id: u.id, pedido_id, tipo, mensaje: recortar(mensaje) })) });
  }
}

/** Avisa a todos los ADMIN activos (salvo a quien hizo el cambio). */
export async function notificarAdmins(tx, { pedido_id, tipo, mensaje, excepto }) {
  const admins = await tx.usuarios.findMany({ where: { rol: 'ADMIN', activo: true, id: { not: excepto } }, select: { id: true } });
  if (admins.length) {
    await tx.notificaciones.createMany({ data: admins.map((u) => ({ usuario_id: u.id, pedido_id, tipo, mensaje: recortar(mensaje) })) });
  }
}

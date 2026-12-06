/** Datos de un usuario que puede ver el navegador. Nunca incluye el hash ni el bloqueo. */
export function usuarioPublico(u) {
  return {
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    rol: u.rol,
    consultorio_id: u.consultorio_id,
    consultorio: u.consultorio ? { id: u.consultorio.id, nombre: u.consultorio.nombre } : undefined,
    debe_cambiar_contrasena: u.debe_cambiar_contrasena,
    activo: u.activo,
    ultimo_acceso: u.ultimo_acceso,
  };
}

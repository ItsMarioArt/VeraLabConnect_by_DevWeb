# Progreso

## Hecho

Al 27-nov-2026, cada bloque en su rama `feature/*`, apiladas en este orden y sin push:

1. `feature/estructura-inicial`: carpetas, `package.json`, `.env.example`, README.
2. `feature/modelo-datos`: 12 tablas, migración inicial con CHECK, siembra, MySQL de desarrollo.
3. `feature/autenticacion`: login con bloqueo, sesiones opacas, contraseña temporal, protecciones.
4. `feature/administracion`: consultorios, usuarios, reseteo de contraseñas, catálogos.
5. `feature/pedidos`: pedidos, estados, entrega con movimientos, archivos en S3, notificaciones.
6. `feature/finanzas`: movimientos manuales, anular y reemplazar, dashboard.
7. `feature/frontend`: todas las pantallas, pruebas unitarias y recorrido e2e con Playwright.

Pruebas: 82 del backend (Vitest + Supertest, base real `_test`, incluido el acceso cruzado
entre consultorios en cada endpoint con autorización), 4 unitarias del frontend y 2 e2e.

## Pendiente

- **Despliegue:** `deploy.sh`, configuración de Nginx (servir `dist/`, proxy de `/api`,
  certificado Let's Encrypt para IP) y PM2. No existe todavía.
- **S3 real:** crear el bucket privado y su política de CORS (permitir `PUT` y `GET` desde el
  origen de la app), y un rol IAM para la EC2. Las pruebas usan un S3 simulado; la subida
  real no se ha probado.
- **Producción:** usuario de MySQL solo con permisos de la app (sin `ALL ON *.*`),
  `TRUST_PROXY=1` detrás de Nginx, `APP_ORIGIN` con la IP pública en https.
- **Limpieza periódica** de sesiones vencidas y de archivos sin confirmar (hoy solo se acumulan).
- **Revisión de QA** de cada rama y PR a `develop` (1 aprobación).

## Decisiones

- **Sesión:** cookie `vl_sesion` con token de 256 bits; en BD solo su SHA-256.
  Expira tras 120 min sin actividad o a las 12 h (configurable). `ultimo_uso` se escribe
  como mucho una vez por minuto para que el polling no escriba en cada petición.
- **CSRF:** además de `SameSite=Strict`, toda petición que cambia datos debe traer
  `Origin` igual a `APP_ORIGIN`.
- **Bloqueo:** 3 fallos bloquean 15 min; además, 10 intentos de login por IP cada 15 min.
  Un solo mensaje genérico para todos los fallos, con el mismo tiempo de respuesta.
- **Contraseñas:** Argon2id (19 MiB, 2 iteraciones), mínimo 10 caracteres, sin reglas de
  composición. Cambiarla cierra las demás sesiones; resetearla las cierra todas.
- **Movimientos:** `UNIQUE(pedido_id, tipo, vigente)` en lugar de `UNIQUE(pedido_id, tipo)`
  para poder anular y reemplazar (ver [modelo-datos.md](modelo-datos.md)).
- **Estados:** solo avanzan; ENTREGADO solo desde TERMINADO y con precio y costo > 0;
  CANCELADO solo desde RECIBIDO. Después de entregar, los precios del pedido ya no cambian.
- **Privacidad:** el consultorio nunca recibe `costo_produccion`. Un recurso de otro
  consultorio responde 404, no 403, para no revelar que existe.
- **Archivos:** el navegador sube directo a S3; tipo y tamaño van firmados en la URL;
  el servidor confirma con `HeadObject`. Máximo 25 MB; PDF, imagen, STL, PLY, OBJ, DCM, ZIP.
- **Ramas:** se apilaron sobre `feature/estructura-inicial` porque `develop` aún no la tiene.
- **Desarrollo en Windows:** MySQL de desarrollo aparte en el puerto 3308 (el 3306 es de
  MySQL80 y el 3307 de MariaDB, ambos ya existentes en el equipo).
- **Paleta (30-nov, a petición del usuario):** principal `#458CB2`, fondo blanco perla
  `#F8F6F1`, detalles en azul marino `#1B4476`. El texto blanco sobre `#458CB2` queda en
  3.7:1 (WCAG AA pide 4.5:1 para texto normal); si se requiere AA, usar `#3A7799` en botones.
- **Conexión a MySQL:** `allowPublicKeyRetrieval` solo en loopback, para que la app conecte
  después de reiniciar MySQL (caching_sha2_password sin TLS).

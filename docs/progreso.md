# Progreso

## Hecho

Cada bloque en su rama `feature/VLC-<clave>-<tema>`, apiladas en este orden (cada una parte de
la anterior), para integrarse a `develop` por PR en el mismo orden:

1. `feature/VLC-5-estructura-base` (27-nov): carpetas, `package.json`, `.env.example`, README.
2. `feature/VLC-5-modelo-datos` (27-nov): 12 tablas, migración inicial con CHECK, siembra,
   MySQL de desarrollo.
3. `feature/VLC-24-autenticacion` (27-nov): login con bloqueo, sesiones opacas, contraseña
   temporal, protecciones.
4. `feature/VLC-24-administracion` (27-nov): consultorios, usuarios, reseteo de contraseñas,
   catálogos.
5. `feature/VLC-26-pedidos` (27-nov): pedidos, estados, entrega con movimientos, archivos en S3,
   avisos.
6. `feature/VLC-29-finanzas` (27-nov): movimientos, anular y reemplazar, resumen financiero.
7. `feature/VLC-25-interfaz` (27 y 30-nov): todas las pantallas, pruebas unitarias y recorrido
   e2e; conexión a MySQL tras reinicio y paleta azul.
8. `feature/VLC-26-archivos-referencia` (30-nov): fotos y video con comentario desde el alta.
9. `feature/VLC-26-reglas-pedido` (30-nov): odontograma FDI o prótesis total, 16 colores VITA,
   material por tipo, calendario con días hábiles, feriados y cupo de 20 por día, y límite de
   archivos (5 imágenes, 1 video, 3 más).
10. `feature/VLC-6-pruebas-y-manuales` (2-dic): S3 local, datos demo, limpieza diaria,
    `probar-todo.ps1`, plan de pruebas y manuales con capturas.
11. `feature/VLC-34-despliegue-aws` (2-dic): archivos de `deploy/` y guía de AWS.
12. `feature/VLC-5-documentacion` (2-dic): README, CHANGELOG, arquitectura y plantilla de PR.

El 2-dic se reescribió la historia de las ramas 1 a 11 para cumplir la revisión de la docente:
clave de Jira en ramas y commits, y commits divididos por funcionalidad. El contenido de cada
rama es idéntico al anterior; se conservan autor, fecha original y coautoría.

Pruebas: 109 del backend (Vitest + Supertest, base real `_test`, incluido el acceso cruzado
entre consultorios en cada endpoint con autorización), 11 unitarias del frontend y 2 e2e
(con el servidor de desarrollo y con el build de producción y la CSP de Nginx), con un S3
local (`backend/scripts/s3-local.js`).

## Pendiente

- **Llevar el código a `main`:** PR de cada rama a `develop` con aprobación de QA, y de
  `develop` a `main`. `deploy.sh` solo publica `main`.
- **Ejecutar la guía de AWS** (`docs/despliegue-aws.md`): EC2, IP elástica, rol de IAM,
  bucket, MySQL, Nginx con certificado para IP, PM2 y cron. Los archivos ya están en `deploy/`;
  falta hacerlo en la cuenta de AWS del equipo.
- **QA y UAT** con `docs/plan-pruebas.md` y los manuales de `docs/manuales/`.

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
  el servidor confirma con `HeadObject`. PDF, imagen, video (MP4, MOV, WEBM), STL, PLY, OBJ,
  DCM, ZIP. Máximo 25 MB, y 200 MB para video (`ARCHIVO_MAX_MB`, `VIDEO_MAX_MB`).
- **Comentario por archivo (30-nov, aprobado por el usuario):** columna nueva
  `pedido_archivos.comentario` VARCHAR(500) NULL, migración `archivo_comentario`. Se escribe
  al subir y no se edita después.
- **Archivos en el alta:** se eligen en el formulario y se suben al crear el pedido. Si alguno
  falla, el pedido queda enviado y el detalle dice cuáles volver a adjuntar.
- **Ramas:** apiladas, cada una sobre la anterior, porque dependen entre sí; se integran a
  `develop` en orden y con *merge commit* para conservar los commits.
- **Desarrollo en Windows:** MySQL de desarrollo aparte en el puerto 3308 (el 3306 es de
  MySQL80 y el 3307 de MariaDB, ambos ya existentes en el equipo).
- **Paleta (30-nov, a petición del usuario):** principal `#458CB2`, fondo blanco perla
  `#F8F6F1`, detalles en azul marino `#1B4476`. El texto blanco sobre `#458CB2` queda en
  3.7:1 (WCAG AA pide 4.5:1 para texto normal); si se requiere AA, usar `#3A7799` en botones.
- **Conexión a MySQL:** `allowPublicKeyRetrieval` solo en loopback, para que la app conecte
  después de reiniciar MySQL (caching_sha2_password sin TLS).
- **Tipos de prótesis (30-nov, aprobado por el usuario):** columnas nuevas
  `tipos_protesis.requiere_color` y `tipos_protesis.materiales` (JSON), migración
  `tipos_color_materiales_y_agenda`. Sin tablas nuevas: siguen siendo 12. La siembra da a
  cada tipo base su color y materiales, y agrega Guarda oclusal y Modelo de estudio (sin
  color). El ADMIN los cambia en Catálogos → Configurar.
- **Piezas:** dientes permanentes FDI (11 a 48) elegidos en un odontograma. La API recibe y
  devuelve un arreglo; la columna sigue siendo texto ("11, 21"). Obligatorias, salvo que sea
  prótesis total.
- **Prótesis total (30-nov, aprobado por el usuario):** columna nueva `pedidos.arcada_total`
  (SUPERIOR, INFERIOR, AMBAS), migración `pedido_arcada_total`, con CHECK que impide piezas y
  arcada a la vez. Si llegan las dos, gana la prótesis total.
- **Color:** guía VITA completa (16): A1, A2, A3, A3.5, A4, B1, B2, B3, B4, C1, C2, C3, C4,
  D2, D3, D4. Obligatorio si el tipo lo pide; si no, se guarda vacío aunque llegue uno.
- **Fecha de entrega:** obligatoria. Solo días hábiles: lunes a viernes que no sean feriado
  oficial. Quedan bloqueados los 3 días hábiles que siguen al ingreso (pedido del lunes →
  primera fecha el viernes). Al editar, los días se cuentan desde el ingreso del pedido.
- **Feriados:** los de descanso obligatorio de la LFT (art. 74), calculados para cualquier
  año en `lib/fechas.js`: 1 ene, primer lunes de feb, tercer lunes de mar, 1 may, 16 sep,
  tercer lunes de nov, 25 dic y 1 oct cada seis años (2030, 2036…). No incluye el día de
  elecciones ni los tradicionales (Semana Santa, 2 nov, 12 dic).
- **Cupo de entregas:** 20 por día (`ENTREGAS_POR_DIA`), sin contar cancelados. Para que dos
  pedidos simultáneos no rebasen el cupo, toda reserva de fecha toma primero un candado
  (`FOR UPDATE` sobre la fila RECIBIDO de `estados_pedido`). La agenda solo dice qué días
  están llenos, no cuántos pedidos tiene cada día ni de quién.
- **Límite de archivos por pedido:** 5 imágenes, 1 video y 3 de lo demás (radiografías,
  escaneos STL, PDF, ZIP), contando los que se agreguen después. Se hace cumplir al confirmar
  la subida, con la fila del pedido bloqueada; quitar un archivo libera su lugar.
- **Despliegue (2-dic):** tres usuarios de MySQL (app solo DML, migraciones con permisos de
  esquema, respaldos de solo lectura). La API usa S3 con un rol de IAM, sin llaves en el
  servidor. Respaldo diario con `mysqldump` a `s3://<bucket>/respaldos/`, que se borran a los
  30 días. Certificado de Let's Encrypt para la IP con el perfil `shortlived` (6 días,
  renovación automática de Certbot).
- **CSP:** sin `unsafe-eval`; por eso Zod corre en modo `jitless` (`frontend/src/zod.js`).
  `style-src` permite `unsafe-inline` por los estilos en línea de React-Bootstrap y Recharts.
  La misma política de `deploy/nginx/cabeceras.conf` se prueba en local con el build de
  producción.
- **Avisos:** cuando un consultorio cancela, el laboratorio recibe un aviso con el motivo.

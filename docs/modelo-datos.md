# Modelo de datos

Fuente de verdad: [backend/prisma/schema.prisma](../backend/prisma/schema.prisma) y sus
migraciones en `backend/prisma/migrations/`. Este documento explica las decisiones.

MySQL 8, InnoDB, utf8mb4. IDs `INT AUTO_INCREMENT`. Fechas `DATETIME(3)` en UTC
(la conexión fija `time_zone = '+00:00'`); la conversión a America/Mexico_City se hace
al mostrar. Dinero en `DECIMAL(12,2)`. Todas las llaves foráneas son `RESTRICT`: no se
borra nada en cascada, las bajas son lógicas (`activo = false`).

## Tablas

| Tabla | Para qué | Notas |
|---|---|---|
| `consultorios` | Clientes del laboratorio | `nombre` único |
| `usuarios` | ADMIN y usuarios de consultorio | `email` único en minúsculas. CHECK: ADMIN sin consultorio, CONSULTORIO con consultorio. `intentos_fallidos` y `bloqueado_hasta` para el bloqueo de 15 min. `debe_cambiar_contrasena` para la contraseña temporal |
| `sesiones` | Sesiones abiertas | Solo guarda el SHA-256 del token (`token_hash`). `ultimo_uso` para la inactividad, `expira_en` para el límite absoluto, `revocada_en` para el logout |
| `tipos_protesis` | Catálogo de trabajos | Lo administra el ADMIN. `requiere_color` dice si el pedido lleva color; `materiales` (JSON, lista de textos) son los que se ofrecen |
| `estados_pedido` | Catálogo fijo de 6 estados | `clave` es lo que usa el código; `es_final` marca ENTREGADO y CANCELADO |
| `pedidos` | Pedido de un consultorio | `precio_venta` y `costo_produccion` los asigna el ADMIN; CHECK de no negativos. `piezas` guarda dientes FDI como "11, 21"; `arcada_total` (SUPERIOR, INFERIOR, AMBAS) marca prótesis total y entonces `piezas` es NULL (CHECK `pedidos_total_sin_piezas_chk`); `color` es uno de los 16 tonos VITA o NULL; `material` sale de la lista del tipo. Índice en `fecha_entrega_solicitada` para el cupo diario |
| `pedido_historial_estados` | Cada cambio de estado | Solo inserción. Guarda estado anterior, nuevo, usuario y comentario |
| `pedido_archivos` | Archivos del pedido en S3 | `s3_key` único. `confirmado_en` vacío hasta que termina la subida. `comentario` opcional (500) sobre qué muestra el archivo |
| `categorias_movimiento` | Clasifica movimientos | `es_sistema` marca las dos que usa la entrega |
| `movimientos_financieros` | Ingresos, costos y gastos | Ver abajo |
| `notificaciones` | Avisos dentro de la app | `leida_en` vacío = no leída |
| `auditoria_eventos` | Bitácora de seguridad y cambios | `detalle` en JSON; sin contraseñas ni tokens |

## movimientos_financieros

- `tipo`: `INGRESO`, `COSTO_PRODUCCION` o `GASTO`. Los dos primeros se crean solos al
  pasar un pedido a ENTREGADO; el ADMIN puede registrar ingresos y gastos manuales.
- `monto` siempre positivo (CHECK); el signo lo da el `tipo`.
- **Corregir = anular y crear otro.** Anular llena `anulado_en`, `anulado_por_id` y
  `motivo_anulacion`; el reemplazo apunta al original con `reemplaza_a_id`.
- **Desviación consciente de `UNIQUE(pedido_id, tipo)`:** con esa regla literal no se
  podría reemplazar un ingreso anulado de un pedido. Se usa `UNIQUE(pedido_id, tipo, vigente)`,
  donde `vigente` es `1` mientras cuenta y `NULL` al anularse (MySQL permite varios NULL
  en un índice único). Resultado: un solo INGRESO y un solo COSTO_PRODUCCION vigentes por
  pedido, y los anulados se conservan. Un CHECK obliga a que `vigente` y `anulado_en`
  sean coherentes.
- El dashboard suma solo filas con `vigente = 1`.

## Catálogos sembrados

`npm run db:seed` (idempotente) carga los 6 estados, 8 categorías (2 de sistema),
8 tipos de prótesis de ejemplo y, si no hay ninguno, un ADMIN con contraseña temporal.

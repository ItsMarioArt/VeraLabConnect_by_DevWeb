# Registro de cambios

Los cambios importantes de VeraLab Connect, por versión. El formato sigue
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones siguen
[Versionado Semántico](https://semver.org/lang/es/). Entre paréntesis, la clave de Jira.

## [1.0.0] - 2026-12-06

Primera entrega: todo lo integrado en `develop` pasa a `main`.

### Agregado

- Estructura del proyecto: backend, frontend y documentación (VLC-5).
- Modelo de datos de 12 tablas en MySQL 8 con Prisma, migraciones con restricciones CHECK y
  siembra de catálogos y del primer ADMIN (VLC-5).
- Autenticación con sesiones de token opaco, bloqueo tras 3 intentos fallidos, límite por IP,
  contraseña temporal de un solo uso y verificación de origen (VLC-24).
- Administración de consultorios, usuarios y catálogos, con bajas lógicas (VLC-24).
- Pedidos con archivos en S3 mediante URL firmadas, estados con historial, entrega que registra
  el ingreso y el costo, y avisos (VLC-26, VLC-27, VLC-28).
- Movimientos financieros con anulación y reemplazo, y resumen financiero (VLC-29, VLC-30).
- Interfaz completa en React con guía visual de avance y actualización cada 15 s (VLC-25).
- Pedido nuevo con odontograma FDI o prótesis total por arcada, 16 tonos VITA y materiales
  según el tipo de trabajo (VLC-26).
- Calendario de entrega: solo días hábiles, sin feriados oficiales, después de tres días
  hábiles y con cupo de 20 pedidos por día (VLC-26).
- Archivos de referencia con comentario: hasta 5 imágenes, 1 video y 3 archivos más (VLC-26).
- S3 local, datos de demostración, limpieza diaria, batería `probar-todo.ps1` y plan de
  pruebas (VLC-6).
- Manuales del consultorio y del laboratorio con capturas (VLC-35).
- Archivos y guía de despliegue en AWS EC2 con Nginx, PM2, certificado de Let's Encrypt para la
  IP y respaldo diario a S3 (VLC-34).
- Referencias a la documentación del proyecto en Drive, agregadas por cada integrante en
  carpetas dentro de `docs/`.

### Corregido

- La API no podía conectarse a MySQL después de reiniciarlo (VLC-5).
- El laboratorio no recibía aviso cuando un consultorio cancelaba un pedido (VLC-27).

[1.0.0]: https://github.com/ItsMarioArt/VeraLabConnect_by_DevWeb/releases/tag/v1.0.0

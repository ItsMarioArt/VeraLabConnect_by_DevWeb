# VeraLab Connect

App web para gestionar pedidos de prótesis dentales de VeraLab, con módulo financiero.
Sin chat. Sin autorregistro de usuarios.

## Roles
- CONSULTORIO: crea pedidos, adjunta archivos y ve el seguimiento. Solo ve sus propios pedidos.
- ADMIN: todo lo anterior, más cambiar estados, asignar precio y costo, movimientos
  financieros, dashboard, y alta/baja/edición de usuarios y reseteo de contraseñas.

## Stack (decidido, no cambiar sin avisar)
- Frontend: React SPA + Vite, React Router, TanStack Query (polling 15 s),
  React Hook Form + Zod, React-Bootstrap, Recharts.
- Backend: Node.js LTS + Express 5, Prisma, Zod, helmet, express-rate-limit, pino.
- BD: MySQL 8 (InnoDB, utf8mb4), en la misma EC2, solo en 127.0.0.1.
- Sesión: token opaco en tabla `sesiones`, cookie httpOnly + Secure + SameSite=Strict. NO JWT.
- Archivos: S3 privado con URLs prefirmadas (menos de 5 min).
- Pruebas: Vitest + Supertest, Playwright.
- Solo software libre o con prueba gratuita.

## Infraestructura
EC2 t3.small Ubuntu, Nginx, PM2. Sin dominio: acceso por IP pública (Elastic IP) con
certificado Let's Encrypt para IP. Despliegue con deploy.sh desde `main`.

## Modelo de datos (12 tablas)
usuarios, consultorios, sesiones, tipos_protesis, estados_pedido, pedidos,
pedido_historial_estados, pedido_archivos, categorias_movimiento,
movimientos_financieros, notificaciones, auditoria_eventos.

Reglas:
- Dinero en DECIMAL(12,2). Nunca float. IDs autoincrementales. Bajas lógicas.
- Estados: RECIBIDO, EN_DISENO, EN_FABRICACION, TERMINADO, ENTREGADO, CANCELADO.
  Cada cambio escribe en pedido_historial_estados (solo insert).
- Pedido editable o cancelable solo en RECIBIDO.
- Pasar a ENTREGADO: una transacción con bloqueo de fila que crea el INGRESO
  (precio_venta) y el COSTO_PRODUCCION (costo_produccion). UNIQUE(pedido_id, tipo).
- El dashboard suma solo movimientos_financieros. Corregir = anular y crear otro.
- Login: 3 intentos fallidos bloquean la cuenta 15 min, más límite por IP. Mensajes de
  error genéricos. Argon2id. Contraseña temporal de un solo uso con cambio obligatorio.
- Autorización siempre en el servidor: CONSULTORIO filtra por su consultorio_id.
- Zona horaria America/Mexico_City; fechas en UTC en la BD.

## Convenciones
- Ramas feature/* desde develop. PR a develop con 1 aprobación de QA.
  develop pasa a main por PR al cierre de cada sprint.
- Nunca push directo a main ni a develop. Nunca commitear .env.
- Commits en español, formato convencional (feat:, fix:, chore:).
- Calendario: construcción hasta el 4-dic, QA/UAT hasta el 8-dic, cierre el 11-dic.

## Cómo trabajar
- Tareas pequeñas, una a la vez. No hagas push salvo que se pida.
- Pide confirmación antes de cambiar el modelo de datos.
- Todo endpoint con autorización lleva pruebas de acceso cruzado entre consultorios.
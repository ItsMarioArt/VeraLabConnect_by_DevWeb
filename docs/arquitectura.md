# Arquitectura de VeraLab Connect

Cómo está construido el sistema que hay en este repositorio. Si otro documento del proyecto
dice algo distinto, manda lo que está aquí y en el código; la sección final lista las
diferencias conocidas con el diseño original.

## Vista general

```mermaid
flowchart LR
    U[Navegador<br/>consultorio o laboratorio] -- HTTPS por IP --> N[Nginx]
    N -- archivos estáticos --> W[Interfaz React<br/>/srv/veralab/www]
    N -- /api --> A[API Node.js + Express<br/>PM2, 127.0.0.1:3000]
    A -- Prisma --> M[(MySQL 8<br/>127.0.0.1)]
    A -- URL firmadas, HeadObject --> S[(S3 privado<br/>pedidos/ y respaldos/)]
    U -- subida y descarga directas<br/>con URL firmada --> S
    C[cron: respaldo y limpieza] --> M
    C --> S
```

Todo corre en una sola EC2 t3.small con Ubuntu 24.04, salvo los archivos, que van a S3. No hay
dominio: se entra por la IP elástica con un certificado de Let's Encrypt para IP.

## Componentes

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| Interfaz | React 19 SPA con Vite, React Router, TanStack Query, React Hook Form + Zod, React-Bootstrap, Recharts | Pantallas de ambos roles; consulta la API cada 15 s para mostrar avances y avisos |
| Nginx | Nginx (paquete de Ubuntu) | HTTPS, sirve la interfaz, reenvía `/api` a la API, cabeceras de seguridad y CSP |
| API | Node.js 24, Express 5, Prisma 7, Zod, helmet, express-rate-limit, pino | Reglas de negocio, autorización, sesiones y firma de URL de S3 |
| Base de datos | MySQL 8, InnoDB, utf8mb4 | 12 tablas; fechas en UTC; dinero en DECIMAL(12,2) |
| Almacenamiento | Amazon S3, acceso público bloqueado | Archivos de los pedidos y respaldos de la base |
| Procesos | PM2 y cron | Mantener viva la API; respaldo y limpieza nocturnos |

## API por módulos

```
backend/src/
  app.js, server.js      Express, helmet, límites, verificación de origen, sesión
  auth/                  login, sesiones opacas, middlewares de sesión y de rol
  admin/                 consultorios, usuarios, catálogos (solo ADMIN)
  pedidos/               pedidos, reglas (color, material, días hábiles, cupo), estados, archivos
  finanzas/              movimientos y resumen financiero (solo ADMIN)
  notificaciones/        avisos por usuario
  lib/                   errores, auditoría, dinero, fechas, almacenamiento S3
  mantenimiento.js       limpieza de sesiones y subidas abandonadas
```

Cada ruta valida su entrada con Zod y responde errores con el mismo formato
(`{ error: { codigo, mensaje, detalles } }`).

## Flujos principales

**Inicio de sesión.** La API compara la contraseña con su hash Argon2id, crea un token aleatorio
de 256 bits, guarda solo su SHA-256 en `sesiones` y lo entrega en la cookie `vl_sesion`
(httpOnly, Secure, SameSite=Strict). Tres fallos seguidos bloquean la cuenta 15 minutos; además
hay un límite de intentos por IP. La sesión vence tras 2 horas sin uso o a las 12 horas.

**Pedido con archivos.** El navegador crea el pedido; la API revisa color y material contra el
tipo de trabajo, y la fecha contra los días hábiles, los feriados oficiales y el cupo diario
(con un candado en la base para que dos pedidos simultáneos no rebasen el cupo). Para cada
archivo, la API registra el archivo y devuelve una URL firmada; el navegador sube directo a
S3 y la API confirma con `HeadObject` que el archivo llegó completo.

**Entrega.** En una transacción con la fila del pedido bloqueada, la API pasa el pedido a
Entregado y crea en `movimientos_financieros` el ingreso (precio de venta) y el costo de
producción. Un índice único impide que se registren dos veces. El resumen financiero solo suma
`movimientos_financieros`; para corregir, se anula y se registra otro.

## Seguridad

- **Autorización en el servidor:** un consultorio solo ve lo suyo (filtro por `consultorio_id`);
  lo de otro consultorio responde 404. El consultorio nunca recibe el costo de producción.
- **CSRF:** cookie SameSite=Strict y verificación del encabezado `Origin` en cada escritura.
- **Contraseñas:** Argon2id; contraseña temporal de un solo uso con cambio obligatorio.
- **Archivos:** tipo y tamaño firmados en la URL; descargas siempre como adjunto.
- **Navegador:** CSP sin `unsafe-eval`, `X-Frame-Options`, `nosniff`; se prueba en local contra
  el build de producción (`npm run test:e2e:produccion`).
- **Servidor:** MySQL solo en 127.0.0.1, con usuarios separados para la app (solo datos), las
  migraciones y los respaldos; S3 con un rol de IAM, sin llaves guardadas.
- **Auditoría:** `auditoria_eventos` registra quién hizo cada acción importante.

## Calidad

Vitest + Supertest contra una base MySQL real (incluido el acceso cruzado entre consultorios en
cada ruta con autorización), pruebas unitarias del frontend y recorridos de Playwright.
Detalle en [plan-pruebas.md](plan-pruebas.md).

## Diferencias con el diseño original

Estas decisiones cambiaron durante la construcción. Los documentos de diseño (arquitectura y plan
de trabajo) deben actualizarse para coincidir con lo construido:

| Tema | Diseño original | Construido | Consecuencia |
|---|---|---|---|
| Base de datos | PostgreSQL (documento de arquitectura) | MySQL 8 | Mismo motor que el modelo relacional del diseño de datos (MySQL 3FN) |
| Hospedaje de la base | AWS RDS (plan de trabajo) | MySQL en la misma EC2, solo en 127.0.0.1 | Un solo servidor y menor costo; los respaldos los hace `deploy/respaldo.sh` a S3 cada noche |
| Acceso | Dominio propio (tarea VLC-34 en Jira) | IP elástica con certificado de Let's Encrypt para IP | El certificado dura 6 días y Certbot lo renueva solo |

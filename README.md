# VeraLab Connect

Sistema web del laboratorio dental **VeraLab** para recibir y dar seguimiento a los pedidos de
prótesis de sus consultorios, con un módulo financiero para el laboratorio.

Proyecto de la materia Gestión de Proyectos de Software, Equipo 5 (DevWeb), ITSJR.

## Qué hace

- **Consultorios:** envían pedidos (dientes en numeración FDI o prótesis total, color VITA,
  material, fecha de entrega en un calendario con días hábiles y cupo diario) con fotos, video
  y radiografías comentadas, y siguen su avance hasta la entrega.
- **Laboratorio (ADMIN):** avanza los pedidos, asigna precio y costo, administra consultorios,
  usuarios y catálogos, registra gastos e ingresos y consulta el resumen financiero.
- Sin autorregistro ni chat: las cuentas las crea el laboratorio.

## Stack

| Capa | Tecnología |
|---|---|
| Interfaz | React 19 + Vite, React Router, TanStack Query, React Hook Form + Zod, React-Bootstrap, Recharts |
| API | Node.js 24 LTS, Express 5, Prisma 7, Zod, helmet, express-rate-limit, pino |
| Base de datos | MySQL 8 (InnoDB, utf8mb4) en el mismo servidor, solo en 127.0.0.1 |
| Archivos | Amazon S3 privado con URL firmadas de menos de 5 minutos |
| Sesión | Token opaco en la tabla `sesiones`, cookie httpOnly, Secure y SameSite=Strict |
| Pruebas | Vitest + Supertest, Playwright |
| Producción | AWS EC2 (Ubuntu), Nginx, PM2, certificado de Let's Encrypt para la IP |

La arquitectura completa está en [docs/arquitectura.md](docs/arquitectura.md).

## Requisitos

- **Node.js 24** (24.11 o posterior) y npm.
- **MySQL 8.0** instalado. En Windows, `backend/scripts/mysql-dev.ps1` crea una instancia aparte
  para desarrollo sin tocar otros servidores.
- **Git**, y PowerShell en Windows para los scripts de desarrollo.

## Instalación

```powershell
git clone https://github.com/ItsMarioArt/VeraLabConnect_by_DevWeb.git
cd VeraLabConnect_by_DevWeb

cd backend
npm install
./scripts/mysql-dev.ps1 init     # MySQL de desarrollo en 127.0.0.1:3308
copy .env.example .env           # llénalo con lo que imprime init (ver backend/README.md)
npm run db:migrate
npm run db:seed                  # imprime una vez la contraseña temporal del primer ADMIN
npm run db:demo                  # opcional: datos de demostración

cd ../frontend
npm install
npx playwright install chromium  # solo para las pruebas en navegador
```

## Ejecución

En tres terminales:

```powershell
cd backend; ./scripts/mysql-dev.ps1 start; npm run s3:local   # base de datos y S3 local
cd backend; npm run dev                                        # API en http://127.0.0.1:3000
cd frontend; npm run dev                                       # interfaz en http://localhost:5173
```

Abre **http://localhost:5173** (no `127.0.0.1`: la API solo acepta el origen configurado).
Con los datos demo, todas las cuentas usan `demo-veralab-2026`; el ADMIN es
`laboratorio@demo.mx`.

## Pruebas

```powershell
./probar-todo.ps1
```

Corre las pruebas de la API contra MySQL, las unitarias del frontend, la compilación y el
recorrido en navegador (con el servidor de desarrollo y con el build de producción y la CSP de
Nginx). Los casos manuales para QA y UAT están en [docs/plan-pruebas.md](docs/plan-pruebas.md).

## Despliegue

`deploy/deploy.sh` publica la rama `main` en la EC2. La instalación inicial, paso a paso, está en
[docs/despliegue-aws.md](docs/despliegue-aws.md).

## Estructura

```
backend/    API: src/ (auth, admin, pedidos, finanzas, notificaciones), prisma/, test/, scripts/
frontend/   Interfaz: src/ (paginas, componentes), e2e/, manual/
deploy/     Nginx, PM2, scripts de despliegue y respaldo, políticas de AWS
docs/       Arquitectura, modelo de datos, plan de pruebas, despliegue, manuales, progreso
```

## Documentación

| Documento | Contenido |
|---|---|
| [docs/arquitectura.md](docs/arquitectura.md) | Componentes, flujo de datos, seguridad y despliegue |
| [docs/modelo-datos.md](docs/modelo-datos.md) | Las 12 tablas y sus reglas |
| [docs/plan-pruebas.md](docs/plan-pruebas.md) | Batería automática y casos manuales |
| [docs/despliegue-aws.md](docs/despliegue-aws.md) | Instalación en AWS |
| [docs/manuales/](docs/manuales/) | Manual del consultorio y del laboratorio |
| [docs/progreso.md](docs/progreso.md) | Hecho, pendiente y decisiones |
| [CHANGELOG.md](CHANGELOG.md) | Cambios por versión |

## Flujo de trabajo con Git

- **Ramas:** `main` (lo entregado), `develop` (integración) y `feature/VLC-<clave>-<tema>`
  creadas desde `develop`, con la clave de la tarea de Jira; por ejemplo
  `feature/VLC-26-pedidos`.
- **Commits:** formato convencional, en español, con la clave de Jira:
  `feat(VLC-26): agrega el formulario de pedido nuevo`. Tipos: `feat`, `fix`, `test`, `docs`,
  `chore`. Un commit por funcionalidad.
- **Pull requests:** cada rama entra a `develop` por PR con la aprobación de otro integrante,
  usando *Create a merge commit* (no *squash*, para conservar los commits). `develop` pasa a
  `main` por PR al cierre de cada sprint.
- **Versiones:** cada entrega en `main` se marca con una etiqueta semántica (`v1.0.0`) y su
  release; los cambios se anotan en [CHANGELOG.md](CHANGELOG.md).
- Nunca se hace push directo a `main` ni a `develop`, y nunca se sube un `.env`.

## Equipo 5 (DevWeb)

Mario Alberto Arteaga Argueta, Luis Enrique Hernandez Ruiz, Andrea Saenz Olvera, Lorena
Guadalupe Granados Ceja, Mariana Trejo Escobar y Noemi Paulin Hernandez. Los roles están en la
Matriz RACI del plan de configuración.

# VeraLab Connect

![Versión](https://img.shields.io/badge/versión-1.0.0-1b4476)
![Node.js](https://img.shields.io/badge/Node.js-24_LTS-458cb2)
![React](https://img.shields.io/badge/React-19-458cb2)
![MySQL](https://img.shields.io/badge/MySQL-8-458cb2)
![AWS](https://img.shields.io/badge/AWS-EC2_+_S3-458cb2)

Sistema web del laboratorio dental **VeraLab** para recibir y dar seguimiento a los pedidos de
prótesis de sus consultorios, con un módulo financiero para el laboratorio.

Proyecto de la materia Gestión de Proyectos de Software del ITSJR, Equipo 5 (DevWeb).
Versión actual: **1.0.0**, del 6 de diciembre de 2026 ([cambios](CHANGELOG.md)).

| Pedidos del consultorio | Resumen financiero del laboratorio |
|---|---|
| ![Lista de pedidos con la guía de avance](docs/manuales/img/c03-pedidos.png) | ![Resumen financiero con gráficas por mes](docs/manuales/img/a11-resumen.png) |

## Contenido

- [Qué hace](#qué-hace)
- [Stack](#stack)
- [Instalación y ejecución](#instalación-y-ejecución)
- [Pruebas](#pruebas)
- [Despliegue](#despliegue)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Documentación](#documentación)
- [Flujo de trabajo con Git](#flujo-de-trabajo-con-git)
- [Equipo](#equipo)

## Qué hace

| Rol | Puede |
|---|---|
| **Consultorio** | Enviar pedidos con dientes en numeración FDI o prótesis total, color VITA, material y fecha de entrega en un calendario con días hábiles, feriados y cupo diario. Adjuntar fotos, un video y radiografías con comentario. Seguir el avance de sus pedidos y recibir avisos. |
| **Laboratorio (ADMIN)** | Todo lo anterior para cualquier consultorio, más: avanzar los pedidos hasta la entrega, asignar precio y costo, administrar consultorios, usuarios y catálogos, registrar gastos e ingresos y consultar el resumen financiero. |

No hay autorregistro ni chat: las cuentas las crea el laboratorio. Cada consultorio solo ve
sus propios pedidos y nunca ve el costo de producción.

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

## Instalación y ejecución

**Requisitos:** Node.js 24 (24.11 o posterior), MySQL 8.0 instalado y Git. En Windows,
`backend/scripts/mysql-dev.ps1` crea una instancia de MySQL aparte para desarrollo, sin tocar
otros servidores.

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
```

Para usar la app, en tres terminales:

```powershell
cd backend; ./scripts/mysql-dev.ps1 start; npm run s3:local   # base de datos y S3 local
cd backend; npm run dev                                        # API en http://127.0.0.1:3000
cd frontend; npm run dev                                       # interfaz en http://localhost:5173
```

Abre **http://localhost:5173** (no `127.0.0.1`: la API solo acepta el origen configurado).
Con los datos de demostración, todas las cuentas usan la contraseña `demo-veralab-2026`:

| Cuenta | Rol |
|---|---|
| `laboratorio@demo.mx` | Laboratorio (ADMIN) |
| `paula@sonrisa.demo.mx` | Consultorio: Clínica Dental Sonrisa |
| `ana@hernandez.demo.mx` | Consultorio: Consultorio Dra. Hernández |
| `luis@integral.demo.mx` | Consultorio: Ortodoncia Integral del Bajío |

En el servidor, los mismos datos se cargan con `npm run db:demo -- --servidor` (en `backend/`).
Ahí la contraseña es aleatoria y se muestra una sola vez, porque la app está en una IP pública.

## Pruebas

```powershell
./probar-todo.ps1
```

Corre las pruebas de la API contra MySQL (incluido el acceso cruzado entre consultorios), las
unitarias del frontend, la compilación y el recorrido completo en navegador, con el servidor de
desarrollo y con el build de producción y la CSP de Nginx. La primera vez hace falta
`npx playwright install chromium` en `frontend/`. Los casos manuales para QA y UAT están en
[docs/plan-pruebas.md](docs/plan-pruebas.md).

## Despliegue

`deploy/deploy.sh` publica la rama `main` en la EC2. La instalación inicial, paso a paso, está en
[docs/despliegue-aws.md](docs/despliegue-aws.md).

## Estructura del repositorio

```
backend/    API: src/ (auth, admin, pedidos, finanzas, notificaciones), prisma/, test/, scripts/
frontend/   Interfaz: src/ (paginas, componentes), e2e/, manual/
deploy/     Nginx, PM2, scripts de despliegue y respaldo, políticas de AWS
docs/       Arquitectura, modelo de datos, pruebas, despliegue, manuales y entregables del equipo
```

## Documentación

| Documento | Contenido |
|---|---|
| [Arquitectura](docs/arquitectura.md) | Componentes, flujos, seguridad y diferencias con el diseño original |
| [Modelo de datos](docs/modelo-datos.md) | Las 12 tablas y sus reglas |
| [Plan de pruebas](docs/plan-pruebas.md) | Batería automática y casos manuales |
| [Despliegue en AWS](docs/despliegue-aws.md) | Instalación en EC2 paso a paso |
| [Manual del consultorio](docs/manuales/manual-consultorio.md) | Uso de la app para los consultorios |
| [Manual del laboratorio](docs/manuales/manual-administrador.md) | Uso de la app para el ADMIN |
| [Progreso](docs/progreso.md) | Lo hecho, lo pendiente y las decisiones |
| [CHANGELOG](CHANGELOG.md) | Cambios por versión |

## Flujo de trabajo con Git

- **Ramas:** `main` (lo entregado), `develop` (integración) y `feature/VLC-<clave>-<tema>`
  creadas desde `develop`, con la clave de la tarea de Jira; por ejemplo
  `feature/VLC-26-pedidos`.
- **Commits:** formato convencional, en español, con la clave de Jira:
  `feat(VLC-26): agrega el formulario de pedido nuevo`. Tipos: `feat`, `fix`, `test`, `docs`,
  `chore`. Un commit por funcionalidad.
- **Pull requests:** cada rama entra a `develop` por PR con la aprobación de otro integrante,
  usando *Create a merge commit* (no *squash*, para conservar los commits). `develop` pasa a
  `main` por PR al cierre de cada sprint. `main` y `develop` están protegidas.
- **Versiones:** cada entrega en `main` se marca con una etiqueta semántica (`v1.0.0`) y su
  release; los cambios se anotan en [CHANGELOG.md](CHANGELOG.md).
- Nunca se hace push directo a `main` ni a `develop`, y nunca se sube un `.env`.

## Equipo

Equipo 5 (DevWeb). Los roles están en la Matriz RACI del plan de configuración, y la
documentación de cada integrante, en su carpeta de `docs/`.

| Integrante | GitHub | Documentación |
|---|---|---|
| Mario Alberto Arteaga Argueta | [@ItsMarioArt](https://github.com/ItsMarioArt) | Código y [docs/](docs/) |
| Luis Enrique Hernandez Ruiz | [@Luis23590232](https://github.com/Luis23590232) | [Entregables_Hernandez](docs/Entregables_Hernandez/) |
| Andrea Saenz Olvera | [@AndreaGF1318](https://github.com/AndreaGF1318) | [entregables_Saenz](docs/entregables_Saenz/) |
| Lorena Guadalupe Granados Ceja | [@loreluuuu](https://github.com/loreluuuu) | [entregables_Granados](docs/entregables_Granados/) |
| Mariana Trejo Escobar | [@Mariana23590218](https://github.com/Mariana23590218) | [Entregables Trejo](docs/Entregables%20Trejo/) |
| Noemi Paulin Hernandez | [@Galleta4](https://github.com/Galleta4) | [entregables_Paulin](docs/entregables_Paulin/) |

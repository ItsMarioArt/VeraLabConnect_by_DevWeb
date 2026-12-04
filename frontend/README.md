# Frontend

SPA de VeraLab Connect: React 19, Vite, React Router, TanStack Query (refresco cada 15 s),
React Hook Form con Zod, React-Bootstrap y Recharts. Pruebas con Vitest y Playwright.

## Puesta en marcha

1. Levanta el backend (ver [backend/README.md](../backend/README.md)).
2. `npm install` y `npm run dev`.
3. Abre **http://localhost:5173** (no `127.0.0.1`): la API solo acepta peticiones desde
   el origen configurado en `APP_ORIGIN`.

Vite reenvía `/api` al backend, así que frontend y API comparten origen y la cookie de
sesión (`SameSite=Strict`) funciona. En producción, Nginx debe hacer lo mismo.

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en el puerto 5173 |
| `npm run build` | Compila a `dist/` |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run test:e2e` | Recorrido completo en Chromium con Playwright |
| `npm run test:e2e:produccion` | El mismo recorrido contra el build de producción con la CSP de Nginx |
| `npm run capturas:manual` | Capturas para `docs/manuales` (con `npm run dev` encendido y datos demo) |

`test:e2e` necesita `E2E_DATABASE_URL` en `backend/.env` (una base terminada en `_e2e`,
que se reinicia en cada corrida) y levanta su propio backend (3100) y frontend (5174).
La primera vez: `npx playwright install chromium`.
Para guardar capturas: `CAPTURAS=<carpeta> npm run test:e2e`.

## Diseño

- Paleta: azul principal `#458CB2` (botones, elemento activo, foco), fondo blanco perla
  `#F8F6F1` y detalles en azul marino `#1B4476` (barra lateral, títulos, enlaces).
- Tipografía única: Atkinson Hyperlegible, alojada en la app (sin CDN).
- El avance de un pedido se muestra como una guía de colorimetría: cinco muestras con
  forma de diente que se rellenan de azul claro a azul marino.
- Colores de las gráficas validados para daltonismo y contraste
  (ingresos `#3A87B8`, costos `#C2506B`, gastos `#B88A1A`). Los ingresos usan una versión
  más saturada del azul principal: `#458CB2` tal cual se lee casi gris como serie.
- Las guardas de ruta solo ordenan la navegación; quien autoriza es siempre el servidor.

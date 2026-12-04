# Plan de pruebas (QA y UAT)

Cómo probar VeraLab Connect en un equipo local antes de subirlo a AWS: primero la batería
automática y después los casos manuales con datos de demostración.

## 1. Preparar el equipo (una vez)

Requisitos: Windows, Node.js 24, MySQL 8.0 instalado (solo sus binarios; el script crea una
instancia aparte) y Git.

```powershell
cd backend
npm install
./scripts/mysql-dev.ps1 init        # MySQL de desarrollo en 127.0.0.1:3308
copy .env.example .env              # y llénalo (ver backend/README.md)
npm run db:migrate
npm run db:seed                     # imprime la contraseña temporal del primer ADMIN
cd ../frontend
npm install
npx playwright install chromium
```

Para que la subida y descarga de archivos funcionen sin AWS, agrega a `backend/.env` el S3
local (las llaves pueden tener cualquier valor):

```
S3_BUCKET=veralab-local
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=local
AWS_SECRET_ACCESS_KEY=local
AWS_ENDPOINT_URL_S3=http://127.0.0.1:4569
```

## 2. Batería automática

Desde la raíz del repositorio:

```powershell
./probar-todo.ps1
```

Corre, en orden, las pruebas de la API contra MySQL (Vitest + Supertest), las unitarias del
frontend, la compilación de producción y el recorrido en navegador (Playwright). Al final
muestra un resumen; si algo falla, termina con error.

| Suite | Qué cubre |
|---|---|
| `backend/test/auth` | Login, bloqueo a los 3 intentos, límite por IP, sesiones, cambio y restablecimiento de contraseña, Origin |
| `backend/test/administracion` | Consultorios, usuarios, catálogos, último ADMIN |
| `backend/test/pedidos` | Pedidos, estados, entrega con movimientos, archivos, acceso cruzado entre consultorios |
| `backend/test/reglas-pedido` | Piezas FDI, prótesis total, color y material por tipo, días hábiles y feriados, cupo de 20 por día (con pedidos simultáneos), límite de archivos |
| `backend/test/finanzas` | Movimientos, anular y reemplazar, resumen financiero |
| `backend/test/mantenimiento` | Limpieza de sesiones y subidas abandonadas |
| `frontend/e2e` | Flujo completo en Chromium: alta de consultorio y usuario, pedido con archivos, edición, avance, entrega, avisos, resumen; y bloqueo de pantallas de ADMIN a un consultorio |

## 3. Pruebas manuales

### Encender todo

En tres terminales:

```powershell
# 1: base de datos (si se reinició el equipo) y S3 local
cd backend; ./scripts/mysql-dev.ps1 start; npm run s3:local
# 2: API
cd backend; npm run dev
# 3: interfaz
cd frontend; npm run dev
```

Carga los datos de demostración una sola vez: `cd backend; npm run db:demo`.
Abre **http://localhost:5173** (no `127.0.0.1`). Todas las cuentas demo usan la contraseña
`demo-veralab-2026`:

| Cuenta | Rol | Consultorio |
|---|---|---|
| `laboratorio@demo.mx` | ADMIN | — |
| `paula@sonrisa.demo.mx` | CONSULTORIO | Clínica Dental Sonrisa |
| `ana@hernandez.demo.mx` | CONSULTORIO | Consultorio Dra. Hernández |
| `luis@integral.demo.mx` | CONSULTORIO | Ortodoncia Integral del Bajío |

Consejo: abre el ADMIN en una ventana normal y el consultorio en una ventana de incógnito,
para tener las dos sesiones a la vez. Para probar el cupo diario sin crear 20 pedidos, arranca
la API con `ENTREGAS_POR_DIA=2` en `backend/.env`.

### Casos

Marca cada caso con ✓ o ✗ y anota lo que viste si falla.

**Acceso y cuentas**

| ID | Rol | Pasos | Resultado esperado | ✓/✗ |
|---|---|---|---|---|
| A1 | — | Entra con una contraseña equivocada 3 veces y luego con la correcta | Mensaje genérico; al tercer error la cuenta queda bloqueada 15 min y la correcta tampoco entra | |
| A2 | ADMIN | Usuarios → Agregar usuario de consultorio | Muestra una contraseña temporal una sola vez | |
| A3 | Nuevo usuario | Entra con la temporal | Pide crear contraseña; no deja usar una de menos de 10 caracteres ni la misma | |
| A4 | ADMIN | Restablecer contraseña de un usuario con sesión abierta | Su sesión se cierra; la nueva temporal funciona | |
| A5 | ADMIN | Da de baja un consultorio con un usuario conectado | El usuario sale al siguiente refresco y ya no puede entrar | |
| A6 | CONSULTORIO | Escribe en la barra `/movimientos`, `/usuarios`, `/dashboard` | No ve esas pantallas | |
| A7 | Cualquiera | Cerrar sesión, usar Atrás del navegador y recargar | Queda en la pantalla de acceso; no se ven datos sin volver a entrar | |

**Pedido nuevo**

| ID | Rol | Pasos | Resultado esperado | ✓/✗ |
|---|---|---|---|---|
| P1 | CONSULTORIO | Enviar sin elegir dientes ni prótesis total | «Elige los dientes del trabajo o marca prótesis total» | |
| P2 | CONSULTORIO | Elegir «Prótesis total superior e inferior» | Se oculta el odontograma; se envía sin dientes | |
| P3 | CONSULTORIO | Tipo «Guarda oclusal» y luego «Corona de zirconia» | La guarda no pide color; la corona sí, con 16 tonos; los materiales cambian según el tipo | |
| P4 | CONSULTORIO | Revisar el calendario | Sábados y domingos, feriados (en rojo) y los 3 días hábiles siguientes no se pueden elegir | |
| P5 | CONSULTORIO | Con `ENTREGAS_POR_DIA=2`, crear 2 pedidos para el mismo día y abrir un tercero | Ese día aparece tachado y no se puede elegir | |
| P6 | CONSULTORIO | Adjuntar 6 fotos | Se agregan 5; la sexta se rechaza con el motivo | |
| P7 | CONSULTORIO | Adjuntar 2 videos | Se agrega uno; el otro se rechaza | |
| P8 | CONSULTORIO | Adjuntar un `.exe` y un PDF de más de 25 MB | Se rechazan con su motivo | |
| P9 | CONSULTORIO | Enviar con una foto y un video comentados | Mensaje «Se adjuntaron 2 archivos»; cada archivo muestra su comentario | |
| P10 | CONSULTORIO | Descargar un archivo | Se baja con su nombre original y abre bien | |

**Seguimiento y estados**

| ID | Rol | Pasos | Resultado esperado | ✓/✗ |
|---|---|---|---|---|
| E1 | ADMIN | Ver la lista y filtrar por consultorio | Ve los de todos; el filtro funciona | |
| E2 | CONSULTORIO | Ver la lista | Solo ve los de su consultorio | |
| E3 | ADMIN | Mover un pedido Recibido → En diseño con comentario | El consultorio recibe el aviso (máximo 15 s) con el comentario | |
| E4 | CONSULTORIO | Intentar editar o cancelar un pedido que ya está En diseño | Los botones ya no aparecen | |
| E5 | CONSULTORIO | Cancelar un pedido en Recibido | Pide motivo; queda Cancelado y el laboratorio recibe un aviso con el motivo | |
| E6 | ADMIN | En un pedido Terminado sin precio, intentar Registrar entrega | No deja: pide precio y costo mayores que cero | |
| E7 | ADMIN | Registrar entrega con precio y costo | En Movimientos aparecen el ingreso y el costo de ese pedido | |
| E8 | ADMIN | Tras entregar, intentar cambiar precios | Ya no se pueden cambiar | |
| E9 | CONSULTORIO | Abrir un pedido entregado | No aparece el costo de producción en ninguna parte | |
| E10 | CONSULTORIO (otro) | Abrir por URL el pedido de otro consultorio (`/pedidos/<id>`) | «El pedido no existe»; no ve ningún dato | |

**Finanzas y catálogos**

| ID | Rol | Pasos | Resultado esperado | ✓/✗ |
|---|---|---|---|---|
| F1 | ADMIN | Registrar un gasto de Renta | Aparece en Movimientos y en el resumen del mes | |
| F2 | ADMIN | Anular un movimiento con reemplazo | El original queda anulado (se ve con «Mostrar anulados»); el resumen usa el nuevo monto | |
| F3 | ADMIN | Montos `-5`, `10.123`, `abc` | Se rechazan | |
| F4 | ADMIN | Resumen: Últimos 6 meses y «Ver como tabla» | Barras por mes, ingresos por consultorio y tabla con las mismas cifras | |
| F5 | ADMIN | Catálogos → Configurar un tipo: quitar el color y cambiar materiales | Un pedido nuevo de ese tipo ya no pide color y ofrece los nuevos materiales | |
| F6 | ADMIN | Desactivar un tipo | Ya no aparece al crear pedidos; los pedidos existentes no cambian | |

**General**

| ID | Pasos | Resultado esperado | ✓/✗ |
|---|---|---|---|
| G1 | Usar la app con el teclado (Tab, Enter, Espacio) | Se llega a todo y el foco se ve | |
| G2 | Ventana angosta (celular) | El menú se acomoda arriba y nada se corta | |
| G3 | Dejar la sesión 2 h sin usar | Al volver pide entrar de nuevo | |

## 4. Al terminar

Si un caso falla, abre un issue en GitHub con el ID del caso, los pasos, lo que esperabas, lo
que pasó y una captura de pantalla.

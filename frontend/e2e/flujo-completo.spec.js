import { expect, test } from '@playwright/test';

// Capturas opcionales para revisar el diseño: CAPTURAS=<carpeta> npm run test:e2e
const captura = async (pagina, nombre) => {
  if (process.env.CAPTURAS) await pagina.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: true, animations: 'disabled' });
};

// Con E2E_PRODUCCION=1 (build + CSP de Nginx), cualquier bloqueo de la CSP hace fallar la prueba.
const bloqueosCsp = [];
async function vigilarCsp(contexto) {
  await contexto.exposeFunction('reportarCsp', (texto) => bloqueosCsp.push(texto));
  await contexto.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) => window.reportarCsp(`${e.violatedDirective}: ${e.blockedURI}`)),
  );
  return contexto.newPage();
}
test.afterEach(() => expect(bloqueosCsp).toEqual([]));

// PNG de 1×1 píxel: basta para que el navegador muestre la miniatura.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqPv/HwAFhQKA0RvlZQAAAABJRU5ErkJggg==', 'base64');

async function entrar(pagina, email, contrasena) {
  await pagina.goto('/acceso');
  await pagina.getByLabel('Correo').fill(email);
  await pagina.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await pagina.getByRole('button', { name: 'Entrar' }).click();
}

async function crearContrasena(pagina, temporal, nueva) {
  await expect(pagina.getByRole('heading', { name: 'Crea tu contraseña' })).toBeVisible();
  await pagina.getByLabel('Contraseña temporal').fill(temporal);
  await pagina.getByLabel('Nueva contraseña', { exact: true }).fill(nueva);
  await pagina.getByLabel('Repite la nueva contraseña').fill(nueva);
  await pagina.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(pagina.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
}

test('del alta de un consultorio a la entrega de su pedido y el resumen financiero', async ({ browser }) => {
  // ---- ADMIN: primer acceso con contraseña temporal.
  const admin = await vigilarCsp(await browser.newContext());
  if (process.env.E2E_PRODUCCION === '1') {
    const inicio = await admin.request.get('/');
    expect(inicio.headers()['content-security-policy']).toContain("default-src 'self'");
  }
  await entrar(admin, 'admin@e2e.mx', 'mala-contrasena');
  await expect(admin.getByRole('alert')).toContainText('No se pudo iniciar sesión');
  await captura(admin, '01-acceso-error');
  await entrar(admin, 'admin@e2e.mx', 'temporal-e2e');
  await captura(admin, '02-crear-contrasena');
  await crearContrasena(admin, 'temporal-e2e', 'laboratorio vera 2026');
  await captura(admin, '03-pedidos-vacio');

  // ---- Alta de consultorio y de su usuario.
  await admin.getByRole('link', { name: 'Consultorios' }).click();
  await admin.getByRole('button', { name: 'Agregar consultorio' }).click();
  await admin.getByLabel('Nombre').fill('Clínica Dental Sonrisa');
  await admin.getByLabel('Responsable').fill('Dra. Paula Ríos');
  await admin.getByRole('button', { name: 'Agregar consultorio' }).last().click();
  await expect(admin.getByRole('cell', { name: 'Clínica Dental Sonrisa' })).toBeVisible();

  await admin.getByRole('link', { name: 'Usuarios' }).click();
  await admin.getByRole('button', { name: 'Agregar usuario' }).click();
  const modal = admin.getByRole('dialog');
  await modal.getByLabel('Nombre').fill('Paula Ríos');
  await modal.getByLabel('Correo').fill('paula@sonrisa.mx');
  await modal.getByLabel('Consultorio', { exact: true }).selectOption({ label: 'Clínica Dental Sonrisa' });
  await modal.getByRole('button', { name: 'Agregar usuario' }).click();
  const temporal = await admin.getByLabel('Contraseña temporal').inputValue();
  expect(temporal).toMatch(/^[A-Za-z2-9]{12}$/);
  await captura(admin, '04-contrasena-temporal');
  await admin.getByRole('button', { name: 'Listo' }).click();

  // ---- Catálogo: cada tipo dice si pide color y qué materiales ofrece.
  await admin.getByRole('link', { name: 'Catálogos' }).click();
  await admin.getByRole('row', { name: /Modelo de estudio/ }).getByRole('button', { name: 'Configurar' }).click();
  const configurar = admin.getByRole('dialog');
  await expect(configurar.getByLabel('Pide color (guía VITA)')).not.toBeChecked();
  await expect(configurar.getByLabel('Materiales')).toHaveValue('Yeso tipo III\nYeso tipo IV\nImpresión 3D');
  await captura(admin, '04b-configurar-tipo');
  await configurar.getByRole('button', { name: 'Cancelar' }).click();

  // ---- CONSULTORIO: crea su contraseña y envía un pedido.
  const consultorio = await vigilarCsp(await browser.newContext());
  await entrar(consultorio, 'paula@sonrisa.mx', temporal);
  await crearContrasena(consultorio, temporal, 'sonrisa segura 2026');
  await expect(consultorio.getByRole('link', { name: 'Movimientos' })).toHaveCount(0); // sin menú financiero

  await consultorio.getByRole('link', { name: 'Nuevo pedido' }).first().click();
  // Una guarda no lleva color; la corona sí, y cada tipo ofrece sus materiales.
  await consultorio.getByLabel('Tipo de trabajo').selectOption({ label: 'Guarda oclusal' });
  await expect(consultorio.getByLabel('Material')).toBeVisible();
  await expect(consultorio.getByLabel('Color', { exact: true })).toHaveCount(0);
  await consultorio.getByLabel('Tipo de trabajo').selectOption({ label: 'Corona de zirconia' });
  await consultorio.getByLabel('Paciente').fill('Mario López');
  // Sin dientes ni prótesis total no se puede enviar; una prótesis total oculta el odontograma.
  await consultorio.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(consultorio.getByText('Elige los dientes del trabajo o marca prótesis total.')).toBeVisible();
  await consultorio.getByLabel('Prótesis total superior e inferior').check();
  await expect(consultorio.getByRole('button', { name: 'Diente 11' })).toHaveCount(0);
  await consultorio.getByLabel('Dientes específicos').check();
  await consultorio.getByRole('button', { name: 'Diente 11' }).click();
  await consultorio.getByRole('button', { name: 'Diente 21' }).click();
  await expect(consultorio.getByText('Elegidos: 11, 21.')).toBeVisible();
  await expect(consultorio.getByLabel('Color', { exact: true }).locator('option')).toHaveCount(17); // 16 tonos VITA y "Elige"
  await consultorio.getByLabel('Color', { exact: true }).selectOption('A2');
  await consultorio.getByLabel('Material').selectOption('Zirconia multicapa');
  await consultorio.getByLabel('Indicaciones').fill('Margen subgingival. Entregar con modelo.');

  // Sin fecha no se envía; en el calendario los fines de semana no se pueden elegir.
  await consultorio.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(consultorio.getByText('Elige la fecha de entrega.')).toBeVisible();
  const calendario = consultorio.getByRole('group', { name: 'Entrega solicitada' });
  await expect(calendario.getByRole('button', { name: /^sábado/ }).first()).toBeDisabled();
  await calendario.locator('button.dia:not([disabled])').first().click();
  await expect(calendario.getByText(/^Entrega el/)).toBeVisible();

  // Archivos de referencia con su comentario, enviados junto con el pedido.
  await consultorio.getByLabel('Elegir archivos').setInputFiles([
    { name: 'sonrisa.png', mimeType: 'image/png', buffer: PNG },
    { name: 'habla.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(60_000, 7) },
    { name: 'sobra.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    { name: 'instalador.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') },
  ]);
  await expect(consultorio.getByRole('alert')).toContainText('instalador.exe: no se aceptan archivos .exe');
  const elegido = (nombre) => consultorio.getByRole('listitem').filter({ hasText: nombre });
  await elegido('sonrisa.png').getByLabel('Comentario sobre este archivo').fill('Color de referencia en los centrales.');
  await elegido('habla.mp4').getByLabel('Comentario sobre este archivo').fill('Fíjense en la línea de la sonrisa al hablar.');
  await elegido('sobra.pdf').getByRole('button', { name: 'Quitar sobra.pdf' }).click();
  await expect(elegido('sobra.pdf')).toHaveCount(0);
  await captura(consultorio, '05a-nuevo-con-archivos');

  await consultorio.getByRole('button', { name: 'Enviar pedido' }).click();
  await expect(consultorio.getByRole('heading', { name: 'Mario López' })).toBeVisible();
  await expect(consultorio.getByText(/Pedido VL-\d+ enviado\. Se adjuntaron 2 archivos\./)).toBeVisible();
  const archivos = consultorio.getByRole('region', { name: 'Archivos' });
  await expect(archivos.getByText('sonrisa.png')).toBeVisible();
  await expect(archivos.getByText('Color de referencia en los centrales.')).toBeVisible();
  await expect(archivos.getByText('habla.mp4')).toBeVisible();
  await expect(archivos.getByText('sobra.pdf')).toHaveCount(0);
  // La descarga sale del almacenamiento con el nombre original y el mismo contenido.
  const [descarga] = await Promise.all([
    consultorio.waitForEvent('download'),
    archivos.getByRole('listitem').filter({ hasText: 'sonrisa.png' }).getByRole('button', { name: 'Descargar' }).click(),
  ]);
  expect(descarga.suggestedFilename()).toBe('sonrisa.png');
  const { readFile } = await import('node:fs/promises');
  expect(Buffer.compare(await readFile(await descarga.path()), PNG)).toBe(0);
  const datos = consultorio.getByRole('region', { name: 'Datos del trabajo' });
  await expect(datos.getByText('11, 21')).toBeVisible();
  await expect(datos.getByText('Zirconia multicapa')).toBeVisible();
  await expect(consultorio.getByText('Costo de producción')).toHaveCount(0);
  await captura(consultorio, '05-pedido-consultorio');

  // Al editar, el formulario trae piezas, material y fecha; agregar un diente se guarda.
  await consultorio.getByRole('button', { name: 'Editar pedido' }).click();
  await expect(consultorio.getByRole('button', { name: 'Diente 11' })).toHaveAttribute('aria-pressed', 'true');
  await expect(consultorio.getByLabel('Material')).toHaveValue('Zirconia multicapa');
  await expect(consultorio.getByRole('group', { name: 'Entrega solicitada' }).getByText(/^Entrega el/)).toBeVisible();
  await consultorio.getByRole('button', { name: 'Diente 12' }).click();
  await consultorio.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(datos.getByText('11, 12, 21')).toBeVisible();

  // ---- ADMIN: ve el aviso, asigna precios y avanza hasta entregar.
  await admin.getByRole('link', { name: 'Pedidos', exact: true }).click();
  await admin.getByRole('cell', { name: 'Mario López' }).click();
  await expect(admin.getByText('Fíjense en la línea de la sonrisa al hablar.')).toBeVisible();
  await admin.getByLabel('Precio de venta').fill('2450.50');
  await admin.getByLabel('Costo de producción').fill('900');
  await admin.getByRole('button', { name: 'Guardar precios' }).click();
  await expect(admin.getByRole('button', { name: 'Precios guardados' })).toBeVisible();

  for (const paso of ['En diseño', 'En fabricación', 'Terminado']) {
    await admin.getByLabel('Mover a').selectOption({ label: paso });
    await admin.getByRole('button', { name: `Mover a ${paso}` }).click();
    await expect(admin.getByRole('listitem').filter({ has: admin.getByText(paso, { exact: true }) }).first()).toBeVisible();
  }
  await captura(admin, '06-pedido-terminado');
  await admin.getByRole('button', { name: 'Registrar entrega' }).click();
  await expect(admin.getByText('Pedido VL-')).toBeVisible();
  await expect(admin.getByLabel('Mover a')).toHaveCount(0);

  // ---- El consultorio ve el pedido entregado y su aviso (polling o recarga).
  await consultorio.reload();
  await expect(consultorio.getByText('Entregado').first()).toBeVisible();
  await consultorio.getByRole('button', { name: /Avisos/ }).click();
  await expect(consultorio.getByText(/pasó a Entregado/)).toBeVisible();
  await captura(consultorio, '07-avisos-consultorio');

  // ---- El resumen refleja el ingreso y el costo.
  await admin.getByRole('link', { name: 'Resumen' }).click();
  await expect(admin.getByText('$2,450.50').first()).toBeVisible();
  await expect(admin.getByText('$1,550.50')).toBeVisible(); // utilidad
  await captura(admin, '08-resumen');

  await admin.getByRole('link', { name: 'Movimientos' }).click();
  await expect(admin.getByRole('cell', { name: /Venta del pedido VL-/ })).toBeVisible();
  await captura(admin, '09-movimientos');

  await admin.getByRole('link', { name: 'Pedidos', exact: true }).click();
  await captura(admin, '10-pedidos-lista');
});

test('el consultorio no puede abrir pantallas de ADMIN aunque escriba la ruta', async ({ page }) => {
  // Reutiliza la cuenta creada en la prueba anterior.
  await entrar(page, 'paula@sonrisa.mx', 'sonrisa segura 2026');
  await expect(page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
  for (const ruta of ['/dashboard', '/movimientos', '/usuarios']) {
    await page.goto(ruta);
    await expect(page).toHaveURL(/\/pedidos$/);
  }
});

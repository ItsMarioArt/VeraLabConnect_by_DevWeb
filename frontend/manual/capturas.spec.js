import { expect, test } from '@playwright/test';

// Ver playwright.manual.config.js. Las cuentas son las de npm run db:demo.
const CARPETA = '../docs/manuales/img';
const CLAVE = 'demo-veralab-2026';

const foto = (pagina, nombre, opciones = {}) => pagina.screenshot({ path: `${CARPETA}/${nombre}.png`, animations: 'disabled', ...opciones });
const fotoDe = (zona, nombre) => zona.screenshot({ path: `${CARPETA}/${nombre}.png`, animations: 'disabled' });

async function entrar(pagina, email) {
  await pagina.goto('/acceso');
  await pagina.getByLabel('Correo').fill(email);
  await pagina.getByLabel('Contraseña', { exact: true }).fill(CLAVE);
  await pagina.getByRole('button', { name: 'Entrar' }).click();
  await expect(pagina.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
}

const abrirPedido = async (pagina, paciente) => {
  await pagina.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Pedidos', exact: true }).click();
  await pagina.getByRole('cell', { name: paciente }).click();
  await expect(pagina.getByRole('heading', { name: paciente })).toBeVisible();
};

test('consultorio', async ({ page }) => {
  await page.goto('/acceso');
  await foto(page, 'c01-acceso');
  await entrar(page, 'paula@sonrisa.demo.mx');
  await foto(page, 'c03-pedidos');

  // Nuevo pedido, lleno pero sin enviar.
  await page.getByRole('link', { name: 'Nuevo pedido' }).first().click();
  await page.getByLabel('Tipo de trabajo').selectOption({ label: 'Corona de zirconia' });
  await page.getByLabel('Paciente').fill('Juana Morales');
  for (const n of [11, 21]) await page.getByRole('button', { name: `Diente ${n}` }).click();
  await page.getByLabel('Color', { exact: true }).selectOption('A2');
  await page.getByLabel('Material').selectOption('Zirconia multicapa');
  await page.getByRole('group', { name: 'Entrega solicitada' }).locator('button.dia:not([disabled])').first().click();
  await page.getByLabel('Indicaciones').fill('Margen subgingival. Favor de entregar con modelo.');
  await foto(page, 'c04-nuevo-pedido', { fullPage: true });

  const piezas = page.locator('fieldset').filter({ has: page.getByText('Dientes específicos') });
  await page.getByLabel('Prótesis total superior e inferior').check();
  await fotoDe(piezas, 'c05-protesis-total');
  await page.getByLabel('Dientes específicos').check();

  // Una "foto" de ejemplo: la imagen del odontograma basta para mostrar la miniatura.
  const imagen = await page.locator('.dientes').screenshot();
  await page.getByLabel('Elegir archivos').setInputFiles([
    { name: 'sonrisa-frontal.png', mimeType: 'image/png', buffer: imagen },
    { name: 'paciente-hablando.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(80_000, 1) },
  ]);
  const elegido = (nombre) => page.getByRole('listitem').filter({ hasText: nombre });
  await elegido('sonrisa-frontal.png').getByLabel('Comentario sobre este archivo').fill('Tono de referencia: los centrales.');
  await elegido('paciente-hablando.mp4').getByLabel('Comentario sobre este archivo').fill('Fíjense en la línea de la sonrisa al hablar.');
  await fotoDe(page.locator('fieldset.archivos-referencia'), 'c06-archivos');

  await abrirPedido(page, 'Diego Ramírez');
  await foto(page, 'c07-detalle', { fullPage: true });

  await page.getByRole('button', { name: /^Avisos/ }).click();
  await foto(page, 'c08-avisos');
  await page.keyboard.press('Escape');

  await abrirPedido(page, 'Carmen Ortiz');
  await page.getByRole('button', { name: 'Cancelar pedido' }).click();
  await foto(page, 'c09-cancelar');
  await page.getByRole('button', { name: 'Conservar pedido' }).click();
});

test('administrador', async ({ page }) => {
  await entrar(page, 'laboratorio@demo.mx');
  await foto(page, 'a01-pedidos');

  await abrirPedido(page, 'Fernando Castillo');
  await foto(page, 'a02-detalle', { fullPage: true });
  await fotoDe(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Laboratorio' }) }), 'a03-precios-y-estado');

  await page.getByRole('link', { name: 'Consultorios' }).click();
  await expect(page.getByRole('cell', { name: 'Clínica Dental Sonrisa' })).toBeVisible();
  await foto(page, 'a04-consultorios');

  await page.getByRole('link', { name: 'Usuarios' }).click();
  await expect(page.getByRole('cell', { name: 'Laura Vera' })).toBeVisible();
  await foto(page, 'a05-usuarios');

  await page.getByRole('link', { name: 'Catálogos' }).click();
  await foto(page, 'a06-catalogos');
  await page.getByRole('row', { name: /Puente fijo/ }).getByRole('button', { name: 'Configurar' }).click();
  await fotoDe(page.locator('.modal-content'), 'a07-configurar-tipo');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();

  await page.getByRole('link', { name: 'Movimientos' }).click();
  const [a, m] = new Date().toISOString().slice(0, 7).split('-').map(Number);
  await page.getByLabel('Desde').fill(new Date(Date.UTC(a, m - 4, 1)).toISOString().slice(0, 10));
  await expect(page.getByRole('cell', { name: 'Renta del local' }).first()).toBeVisible();
  await foto(page, 'a08-movimientos');
  await page.getByRole('button', { name: 'Registrar movimiento' }).click();
  await fotoDe(page.locator('.modal-content'), 'a09-registrar-movimiento');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('row', { name: /Curso de fotografía/ }).getByRole('button', { name: 'Anular' }).click();
  await fotoDe(page.locator('.modal-content'), 'a10-anular-movimiento');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();

  await page.getByRole('link', { name: 'Resumen' }).click();
  await page.getByRole('button', { name: 'Últimos 6 meses' }).click();
  await expect(page.getByRole('heading', { name: 'Por categoría' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Ingresos por consultorio' }).locator('.recharts-bar-rectangle').first()).toBeVisible();
  await foto(page, 'a11-resumen', { fullPage: true });
});

// Datos de demostración para probar a mano: 3 consultorios con sus usuarios, 18 pedidos en
// todos los estados y movimientos de tres meses. Uso: npm run db:demo
//
// Los pedidos se crean y avanzan con la API (en el mismo proceso), así que cumplen las mismas
// reglas que en la app. Solo después se mueven al pasado las fechas de los entregados, para
// que el resumen financiero tenga varios meses.
// No se repite si ya hay datos demo.
//
// En desarrollo (base *_dev) todas las cuentas usan la contraseña fija CONTRASENA_DEMO.
// En el servidor hay que pedirlo a propósito: npm run db:demo -- --servidor. Ahí la contraseña
// es aleatoria y se muestra una sola vez, porque la app está en una IP pública.

// Sin el registro de cada petición: se fija antes de cargar la configuración.
process.env.LOG_LEVEL ??= 'warn';
const { crearApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { prisma } = await import('../src/db.js');
const { generarContrasenaTemporal, hashContrasena } = await import('../src/lib/contrasenas.js');
const { diaLocal, inicioDelDia, sumarDias, sumarDiasHabiles } = await import('../src/lib/fechas.js');

export const CONTRASENA_DEMO = 'demo-veralab-2026';

const SERVIDOR = process.argv.includes('--servidor');
const base = new URL(config.DATABASE_URL).pathname.slice(1);
if ((config.esProduccion || !base.endsWith('_dev')) && !SERVIDOR) {
  console.error(`La base "${base}" no es de desarrollo (*_dev). Para cargar los datos de demostración en el servidor,
ejecuta: npm run db:demo -- --servidor`);
  process.exit(1);
}
const CONTRASENA = SERVIDOR ? generarContrasenaTemporal() : CONTRASENA_DEMO;

const CONSULTORIOS = [
  { nombre: 'Clínica Dental Sonrisa', responsable: 'Dra. Paula Ríos', telefono: '442 123 4567', usuario: ['Paula Ríos', 'paula@sonrisa.demo.mx'] },
  { nombre: 'Consultorio Dra. Hernández', responsable: 'Dra. Ana Hernández', telefono: '442 765 4321', usuario: ['Ana Hernández', 'ana@hernandez.demo.mx'] },
  { nombre: 'Ortodoncia Integral del Bajío', responsable: 'Dr. Luis Torres', telefono: '427 555 0101', usuario: ['Luis Torres', 'luis@integral.demo.mx'] },
];
const ADMIN = ['Laura Vera', 'laboratorio@demo.mx'];
const ARCADA_SUPERIOR = [11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26, 27];

// [consultorio, tipo, paciente, piezas o arcada total, color, material, estado final, precio, costo, meses atrás si se entregó]
const PEDIDOS = [
  [0, 'Corona de zirconia', 'Mario López', [11], 'A2', 'Zirconia multicapa', 'ENTREGADO', '2450.50', '900', 3],
  [1, 'Puente fijo', 'Rosa Martínez', [14, 15, 16], 'A3', 'Zirconia', 'ENTREGADO', '6800', '2600', 3],
  [2, 'Guarda oclusal', 'Jorge Salinas', ARCADA_SUPERIOR, null, 'Bilaminado', 'ENTREGADO', '1500', '420', 2],
  [0, 'Carilla', 'Elena Ruiz', [12, 11, 21, 22], 'B1', 'Disilicato de litio', 'ENTREGADO', '9200', '3800', 2],
  [1, 'Prótesis total', 'Ernesto Díaz', 'AMBAS', 'A3.5', 'Acrílico termocurado', 'ENTREGADO', '7400', '2900', 1],
  [2, 'Corona sobre implante', 'Patricia Gómez', [36], 'A3', 'Zirconia atornillada', 'ENTREGADO', '5300', '2100', 1],
  [0, 'Incrustación', 'Fernando Castillo', [46], 'A2', 'Disilicato de litio', 'TERMINADO', '2100', '780'],
  [1, 'Corona metal-porcelana', 'Lucía Navarro', [26], 'B2', 'Metal no precioso', 'TERMINADO', '1900', '700'],
  [2, 'Modelo de estudio', 'Andrés Vega', ARCADA_SUPERIOR, null, 'Yeso tipo IV', 'EN_FABRICACION', '350', '90'],
  [0, 'Corona de zirconia', 'Sofía Herrera', [21], 'A1', 'Zirconia monolítica', 'EN_FABRICACION', '2300', null],
  [1, 'Prótesis parcial removible', 'Raúl Mendoza', [35, 36, 37], 'A3', 'Cromo-cobalto con acrílico', 'EN_FABRICACION', null, null],
  [2, 'Puente fijo', 'Gabriela Soto', [24, 25, 26], 'A2', 'Disilicato de litio', 'EN_DISENO', null, null],
  [0, 'Carilla', 'Diego Ramírez', [11, 21], 'B1', 'Porcelana feldespática', 'EN_DISENO', null, null],
  [1, 'Corona sobre implante', 'Marta Flores', [46], 'A3.5', 'Zirconia cementada', 'RECIBIDO', null, null],
  [2, 'Guarda oclusal', 'Hugo Cervantes', ARCADA_SUPERIOR, null, 'Acrílico rígido', 'RECIBIDO', null, null],
  [0, 'Prótesis total', 'Carmen Ortiz', 'SUPERIOR', 'A2', 'Acrílico de alto impacto', 'RECIBIDO', null, null],
  [1, 'Incrustación', 'Iván Aguilar', [16], 'B2', 'Resina compuesta', 'RECIBIDO', null, null],
  [2, 'Corona de zirconia', 'Natalia Paredes', [31], 'A2', 'Zirconia multicapa', 'CANCELADO', null, null],
];
const ORDEN = ['RECIBIDO', 'EN_DISENO', 'EN_FABRICACION', 'TERMINADO', 'ENTREGADO'];

/**
 * Inicia sesión contra la app (encendida en un puerto temporal de 127.0.0.1) y devuelve un
 * cliente que manda la cookie a mano: es Secure y aquí no hay HTTPS.
 */
async function sesion(raiz, email) {
  const peticion = (metodo, url, cuerpo, cookie) =>
    fetch(raiz + url, {
      method: metodo,
      headers: { Origin: config.APP_ORIGIN, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}),
    });
  const entrada = await peticion('POST', '/api/auth/login', { email, contrasena: CONTRASENA });
  if (entrada.status !== 200) throw new Error(`No se pudo entrar como ${email}: ${entrada.status}`);
  const cookie = entrada.headers.getSetCookie().find((x) => x.startsWith('vl_sesion=')).split(';')[0];

  const pedir = async (metodo, url, cuerpo) => {
    const ruta = metodo === 'GET' && cuerpo ? `${url}?${new URLSearchParams(cuerpo)}` : url;
    const res = await peticion(metodo, ruta, metodo === 'GET' ? undefined : (cuerpo ?? {}), cookie);
    const datos = res.status === 204 ? null : await res.json();
    if (res.status >= 300) throw new Error(`${metodo} ${url} → ${res.status}: ${JSON.stringify(datos)}`);
    return datos;
  };
  return { get: (u, q) => pedir('GET', u, q), post: (u, c) => pedir('POST', u, c), patch: (u, c) => pedir('PATCH', u, c) };
}

/** Un día hábil del mes que quedó `meses` atrás, cerca del día indicado. */
function diaDeHaceMeses(meses, dia) {
  const [a, m] = diaLocal().split('-').map(Number);
  const fecha = new Date(Date.UTC(a, m - 1 - meses, dia, 12)).toISOString().slice(0, 10);
  return sumarDiasHabiles(sumarDias(fecha, -1), 1);
}

async function main() {
  if (await prisma.consultorios.findFirst({ where: { nombre: CONSULTORIOS[0].nombre } })) {
    console.log('Los datos de demostración ya están cargados; no se repiten.');
    return;
  }
  const hash = await hashContrasena(CONTRASENA);
  await prisma.usuarios.create({ data: { rol: 'ADMIN', nombre: ADMIN[0], email: ADMIN[1], password_hash: hash, debe_cambiar_contrasena: false } });
  for (const { usuario, ...datos } of CONSULTORIOS) {
    const creado = await prisma.consultorios.create({ data: datos });
    await prisma.usuarios.create({ data: { rol: 'CONSULTORIO', consultorio_id: creado.id, nombre: usuario[0], email: usuario[1], password_hash: hash, debe_cambiar_contrasena: false } });
  }

  const servidor = crearApp({ limiteLoginPorIp: 100, limiteGeneralPorMinuto: 100_000 }).listen(0, '127.0.0.1');
  await new Promise((listo) => servidor.once('listening', listo));
  const raiz = `http://127.0.0.1:${servidor.address().port}`;
  try {
    await cargar(raiz);
  } finally {
    servidor.close();
  }
  console.log(`Datos de demostración cargados: ${CONSULTORIOS.length} consultorios, ${PEDIDOS.length} pedidos y movimientos de tres meses.
Contraseña de todos los usuarios demo${SERVIDOR ? ' (se muestra solo esta vez; guárdala)' : ''}: ${CONTRASENA}
  ADMIN        ${ADMIN[1]}
${CONSULTORIOS.map((c) => `  CONSULTORIO  ${c.usuario[1]}  (${c.nombre})`).join('\n')}`);
}

async function cargar(raiz) {
  const admin = await sesion(raiz, ADMIN[1]);
  const consultorios = [];
  for (const c of CONSULTORIOS) consultorios.push(await sesion(raiz, c.usuario[1]));
  const tipos = new Map((await admin.get('/api/tipos-protesis')).tipos.map((t) => [t.nombre, t]));
  const { minima } = await admin.get('/api/pedidos/agenda', { desde: diaLocal(), hasta: sumarDias(diaLocal(), 30) });

  let entregados = 0;
  for (const [i, [quien, tipo, paciente, alcance, color, material, final, precio, costo, mesesAtras]] of PEDIDOS.entries()) {
    const c = consultorios[quien];
    const { pedido } = await c.post('/api/pedidos', {
      tipo_protesis_id: tipos.get(tipo).id,
      paciente,
      ...(Array.isArray(alcance) ? { piezas: alcance } : { arcada_total: alcance }),
      color,
      material,
      // Reparte las entregas en los días hábiles a partir de la primera fecha posible.
      fecha_entrega_solicitada: sumarDiasHabiles(minima, i % 12),
      indicaciones: i % 3 === 0 ? 'Favor de entregar con modelo de trabajo.' : null,
    });
    if (final === 'CANCELADO') {
      await c.post(`/api/pedidos/${pedido.id}/cancelar`, { motivo: 'El paciente pospuso el tratamiento.' });
      continue;
    }
    if (precio || costo) await admin.patch(`/api/pedidos/${pedido.id}/precios`, { precio_venta: precio, costo_produccion: costo });
    for (const estado of ORDEN.slice(1, ORDEN.indexOf(final) + 1)) await admin.post(`/api/pedidos/${pedido.id}/estado`, { estado });

    if (final === 'ENTREGADO') {
      // Al pasado: el pedido, su entrega y sus dos movimientos quedan en ese mes.
      const dia = diaDeHaceMeses(mesesAtras, 8 + (entregados++ % 2) * 10);
      const entrega = new Date(inicioDelDia(dia).getTime() + 17 * 3_600_000);
      await prisma.pedidos.update({
        where: { id: pedido.id },
        data: { creado_en: new Date(entrega.getTime() - 9 * 86_400_000), fecha_entrega_solicitada: new Date(`${dia}T00:00:00Z`), entregado_en: entrega },
      });
      await prisma.movimientos_financieros.updateMany({ where: { pedido_id: pedido.id }, data: { fecha: entrega } });
    }
  }

  // Gastos e ingresos manuales de los tres meses anteriores.
  const categorias = new Map((await admin.get('/api/categorias-movimiento')).categorias.map((c) => [c.nombre, c]));
  const manual = (tipo, categoria, monto, concepto, fecha) =>
    admin.post('/api/movimientos', { tipo, categoria_id: categorias.get(categoria).id, monto, concepto, fecha });
  for (const meses of [3, 2, 1]) {
    await manual('GASTO', 'Renta', '3500', 'Renta del local', diaDeHaceMeses(meses, 1));
    await manual('GASTO', 'Servicios', String(850 + meses * 40), 'Luz, agua e internet', diaDeHaceMeses(meses, 5));
    await manual('GASTO', 'Materiales', String(1100 + meses * 120), 'Bloques de zirconia y yeso', diaDeHaceMeses(meses, 15));
  }
  await manual('INGRESO', 'Otros ingresos', '1200', 'Curso de fotografía dental', diaDeHaceMeses(1, 20));
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}

// S3 local para desarrollo y pruebas e2e. Solo escucha en 127.0.0.1 y guarda los archivos en
// disco, para probar la subida, la confirmación y la descarga sin una cuenta de AWS.
// No valida firmas: nunca se usa en producción (config.js lo impide).
//
// Uso:  npm run s3:local           (carpeta: %LOCALAPPDATA%\VeraLabConnect\s3-local)
//       S3_LOCAL_DIR=<carpeta> PUERTO_S3=4569 node scripts/s3-local.js
// Atiende rutas de estilo /<bucket>/<llave>, que es lo que firma el SDK con un host IP.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

const PUERTO = Number(process.env.PUERTO_S3 ?? 4569);
const RAIZ = path.resolve(
  process.env.S3_LOCAL_DIR ?? path.join(process.env.LOCALAPPDATA ?? path.join(homedir(), '.local', 'share'), 'VeraLabConnect', 's3-local'),
);
mkdirSync(RAIZ, { recursive: true });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'PUT, GET, HEAD, DELETE',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': 'ETag',
};

/** Ruta en disco de una llave, o null si intenta salirse de la carpeta. */
function rutaDe(pathname) {
  const llave = decodeURIComponent(pathname).replace(/^\/+/, '');
  const ruta = path.resolve(RAIZ, llave);
  return llave && ruta.startsWith(RAIZ + path.sep) ? ruta : null;
}

const servidor = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end();
  if (url.pathname === '/salud') return res.writeHead(200).end('ok');

  const ruta = rutaDe(url.pathname);
  if (!ruta) return res.writeHead(400, CORS).end();
  const meta = `${ruta}.meta.json`;

  try {
    if (req.method === 'PUT') {
      mkdirSync(path.dirname(ruta), { recursive: true });
      await pipeline(req, createWriteStream(ruta));
      writeFileSync(meta, JSON.stringify({ tipo: req.headers['content-type'] ?? 'application/octet-stream' }));
      return res.writeHead(200, { ...CORS, ETag: '"local"' }).end();
    }
    if (!existsSync(ruta)) return res.writeHead(404, CORS).end();
    if (req.method === 'DELETE') {
      rmSync(ruta, { force: true });
      rmSync(meta, { force: true });
      return res.writeHead(204, CORS).end();
    }
    const { tipo } = existsSync(meta) ? JSON.parse(readFileSync(meta, 'utf8')) : { tipo: 'application/octet-stream' };
    const cabeceras = { ...CORS, 'Content-Type': tipo, 'Content-Length': statSync(ruta).size, ETag: '"local"' };
    if (req.method === 'HEAD') return res.writeHead(200, cabeceras).end();
    if (req.method === 'GET') {
      // Igual que S3: la URL firmada puede pedir cómo se entrega el archivo.
      const disposicion = url.searchParams.get('response-content-disposition');
      res.writeHead(200, { ...cabeceras, ...(disposicion ? { 'Content-Disposition': disposicion } : {}) });
      return pipeline(createReadStream(ruta), res);
    }
    res.writeHead(405, CORS).end();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500, CORS).end();
  }
});

servidor.listen(PUERTO, '127.0.0.1', () => console.log(`S3 local en http://127.0.0.1:${PUERTO}, archivos en ${RAIZ}`));

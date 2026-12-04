// S3 mínimo para las pruebas e2e: recibe el PUT del navegador con la URL prefirmada
// (estilo ruta: /<bucket>/<llave>) y responde el HeadObject con el que el backend confirma.
// No valida firmas; solo guarda el tamaño de lo recibido.
import { createServer } from 'node:http';

const PUERTO = Number(process.env.PUERTO_S3 ?? 4569);
const tamanos = new Map();

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'PUT, GET, HEAD',
  'Access-Control-Allow-Headers': '*',
};

createServer((req, res) => {
  const llave = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
  if (llave === '/salud') return res.writeHead(200).end('ok');
  if (req.method === 'PUT') {
    let bytes = 0;
    req.on('data', (parte) => (bytes += parte.length));
    req.on('end', () => {
      tamanos.set(llave, bytes);
      res.writeHead(200, { ...cors, ETag: '"e2e"' }).end();
    });
    return;
  }
  if (req.method === 'HEAD') {
    if (!tamanos.has(llave)) return res.writeHead(404).end();
    return res.writeHead(200, { 'Content-Length': tamanos.get(llave), ETag: '"e2e"' }).end();
  }
  res.writeHead(405, cors).end();
}).listen(PUERTO, '127.0.0.1');

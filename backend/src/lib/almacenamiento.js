import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from '../config.js';
import { ErrorApp } from './errores.js';

// En EC2 las credenciales salen del rol IAM; en local, de AWS_ACCESS_KEY_ID y AWS_SECRET_ACCESS_KEY.
let cliente;
function s3() {
  if (!config.S3_BUCKET || !config.AWS_REGION) {
    throw new ErrorApp(503, 'ALMACENAMIENTO_NO_CONFIGURADO', 'El almacenamiento de archivos no está configurado.');
  }
  cliente ??= new S3Client({ region: config.AWS_REGION });
  return cliente;
}

const vigencia = { expiresIn: config.S3_URL_EXPIRES_SECONDS };

/** URL para que el navegador suba el archivo directo a S3. Tipo y tamaño quedan firmados. */
export const urlSubida = (key, tipo_mime, tamano_bytes) =>
  getSignedUrl(s3(), new PutObjectCommand({ Bucket: config.S3_BUCKET, Key: key, ContentType: tipo_mime, ContentLength: tamano_bytes }), vigencia);

/** URL de descarga; fuerza "attachment" para que el navegador no ejecute el archivo. */
export const urlDescarga = (key, nombre) =>
  getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: config.S3_BUCKET,
      Key: key,
      ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`,
    }),
    vigencia,
  );

/** Tamaño del objeto en S3, o null si no existe. */
export async function tamanoObjeto(key) {
  try {
    const r = await s3().send(new HeadObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
    return r.ContentLength ?? null;
  } catch (e) {
    if (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound') return null;
    throw e;
  }
}

/** Borra el objeto de S3. Si ya no existe, no pasa nada. */
export async function borrarObjeto(key) {
  await s3().send(new DeleteObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
}

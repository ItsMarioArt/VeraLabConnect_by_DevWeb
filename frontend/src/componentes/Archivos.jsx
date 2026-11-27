import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Button, Form, ProgressBar } from 'react-bootstrap';
import { api, ErrorApi } from '../api.js';
import { fechaHora, tamano } from '../formato.js';
import { ErrorAlerta } from './ErrorAlerta.jsx';

// El tipo se decide por la extensión: los navegadores suelen mandar vacío el de un .stl.
// Debe coincidir con la lista del servidor (backend/src/pedidos/esquemas.js).
const TIPOS = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  stl: 'model/stl',
  obj: 'model/obj',
  ply: 'application/octet-stream',
  dcm: 'application/octet-stream',
  zip: 'application/zip',
};
const ACEPTA = Object.keys(TIPOS).map((e) => `.${e}`).join(',');

/** Sube un archivo directo a S3 con la URL prefirmada que da el servidor y luego lo confirma. */
async function subir(pedidoId, archivo, alAvanzar) {
  const extension = archivo.name.split('.').pop().toLowerCase();
  const tipo_mime = TIPOS[extension];
  if (!tipo_mime) throw new ErrorApi(400, { error: { mensaje: `No se aceptan archivos .${extension}. Usa PDF, imagen, STL, PLY, OBJ, DCM o ZIP.` } });

  const { archivo: registro, subida } = await api(`/pedidos/${pedidoId}/archivos`, {
    metodo: 'POST',
    cuerpo: { nombre: archivo.name, tipo_mime, tamano_bytes: archivo.size },
  });
  await new Promise((resolver, rechazar) => {
    const xhr = new XMLHttpRequest(); // XHR y no fetch: así hay progreso de subida
    xhr.open(subida.metodo, subida.url);
    for (const [k, v] of Object.entries(subida.cabeceras)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && alAvanzar(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolver() : rechazar(new ErrorApi(xhr.status, { error: { mensaje: 'El almacenamiento rechazó el archivo. Inténtalo de nuevo.' } })));
    xhr.onerror = () => rechazar(new ErrorApi(0));
    xhr.send(archivo);
  });
  await api(`/pedidos/${pedidoId}/archivos/${registro.id}/confirmar`, { metodo: 'POST' });
}

export function Archivos({ pedido, usuario, cerrado, alCambiar }) {
  const entrada = useRef(null);
  const [progreso, setProgreso] = useState(null);
  const subida = useMutation({
    mutationFn: async (lista) => {
      for (const [i, archivo] of [...lista].entries()) {
        await subir(pedido.id, archivo, (pct) => setProgreso({ nombre: archivo.name, pct, n: i + 1, total: lista.length }));
      }
    },
    onSettled: () => {
      setProgreso(null);
      if (entrada.current) entrada.current.value = '';
      alCambiar();
    },
  });
  const descarga = useMutation({
    mutationFn: (id) => api(`/pedidos/${pedido.id}/archivos/${id}/descarga`),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const quitar = useMutation({
    mutationFn: (id) => api(`/pedidos/${pedido.id}/archivos/${id}`, { metodo: 'DELETE' }),
    onSuccess: alCambiar,
  });
  const puedeQuitar = (a) => !cerrado && (usuario.rol === 'ADMIN' || a.subido_por_id === usuario.id);

  return (
    <section className="panel">
      <h2 className="mb-3">Archivos</h2>
      {pedido.archivos.length === 0 ? (
        <p className="texto-suave">{cerrado ? 'Este pedido no tiene archivos.' : 'Adjunta el escaneo, las fotos o la orden firmada.'}</p>
      ) : (
        <ul className="list-unstyled mb-3">
          {pedido.archivos.map((a) => (
            <li key={a.id} className="d-flex align-items-center justify-content-between gap-2 py-2 border-bottom">
              <div className="text-break">
                <div>{a.nombre_original}</div>
                <small className="texto-suave">{tamano(a.tamano_bytes)}, {fechaHora(a.creado_en)}</small>
              </div>
              <div className="d-flex gap-1 flex-none">
                <Button size="sm" variant="outline-secondary" onClick={() => descarga.mutate(a.id)} disabled={descarga.isPending}>Descargar</Button>
                {puedeQuitar(a) && (
                  <Button size="sm" variant="outline-danger" onClick={() => window.confirm(`¿Quitar ${a.nombre_original}?`) && quitar.mutate(a.id)}>Quitar</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ErrorAlerta error={subida.error ?? descarga.error ?? quitar.error} />
      {!cerrado && (
        <>
          <Form.Label htmlFor="archivos" className="d-block">Adjuntar archivos</Form.Label>
          <Form.Control id="archivos" ref={entrada} type="file" multiple accept={ACEPTA} disabled={subida.isPending}
            aria-describedby="ayuda-archivos" onChange={(e) => e.target.files.length && subida.mutate(e.target.files)} />
          <Form.Text id="ayuda-archivos">PDF, JPG, PNG, WEBP, STL, PLY, OBJ, DCM o ZIP.</Form.Text>
          {progreso && (
            <div className="mt-3" aria-live="polite">
              <small>Subiendo {progreso.nombre} ({progreso.n} de {progreso.total})</small>
              <ProgressBar now={progreso.pct} label={`${progreso.pct}%`} visuallyHidden />
            </div>
          )}
        </>
      )}
    </section>
  );
}

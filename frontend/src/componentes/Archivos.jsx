import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from 'react-bootstrap';
import { api } from '../api.js';
import { fechaHora, tamano } from '../formato.js';
import { ErrorAlerta } from './ErrorAlerta.jsx';
import { SeleccionArchivos } from './SeleccionArchivos.jsx';
import { subir } from './subida.js';

export const cuantosArchivos = (n) => (n === 1 ? '1 archivo' : `${n} archivos`);

export function Archivos({ pedido, usuario, cerrado, alCambiar }) {
  const [seleccion, setSeleccion] = useState([]);
  const [progreso, setProgreso] = useState(null);
  const subida = useMutation({
    // Uno por uno: lo que se sube sale de la lista; si algo falla, lo demás queda para reintentar.
    mutationFn: async (lista) => {
      for (const e of lista) {
        setProgreso({ clave: e.clave, pct: 0 });
        await subir(pedido.id, e.archivo, e.comentario, (pct) => setProgreso({ clave: e.clave, pct }));
        setSeleccion((s) => s.filter((x) => x.clave !== e.clave));
      }
    },
    onSettled: () => {
      setProgreso(null);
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
    <section className="panel" aria-labelledby="titulo-archivos">
      <h2 id="titulo-archivos" className="mb-3">Archivos</h2>
      {pedido.archivos.length === 0 ? (
        <p className="texto-suave">{cerrado ? 'Este pedido no tiene archivos.' : 'Adjunta fotos, video, el escaneo o la orden firmada.'}</p>
      ) : (
        <ul className="list-unstyled mb-3">
          {pedido.archivos.map((a) => (
            <li key={a.id} className="d-flex align-items-start justify-content-between gap-2 py-2 border-bottom">
              <div className="text-break">
                <div>{a.nombre_original}</div>
                <small className="texto-suave">{tamano(a.tamano_bytes)}, {fechaHora(a.creado_en)}</small>
                {a.comentario && <p className="comentario-archivo">{a.comentario}</p>}
              </div>
              <div className="d-flex gap-1 flex-shrink-0">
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
          <SeleccionArchivos
            id="archivos"
            etiqueta="Adjuntar archivos"
            seleccion={seleccion}
            alCambiar={setSeleccion}
            deshabilitado={subida.isPending}
            progreso={progreso}
            existentes={pedido.archivos.map((a) => a.tipo_mime)}
          />
          {seleccion.length > 0 && (
            <Button className="mt-3" disabled={subida.isPending} onClick={() => subida.mutate(seleccion)}>
              {subida.isPending ? 'Subiendo…' : `Subir ${cuantosArchivos(seleccion.length)}`}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Form, ProgressBar } from 'react-bootstrap';
import { tamano } from '../formato.js';
import { ACEPTA, esImagen, esVideo, FORMATOS, MAX_COMENTARIO, MAX_MB, MAX_VIDEO_MB, motivoRechazo, repartirPorLimite, tipoDe } from './subida.js';

let ultimaClave = 0;
const nuevoElemento = (archivo) => ({
  clave: ++ultimaClave,
  archivo,
  comentario: '',
  // Solo las fotos llevan miniatura; un video o un escaneo se identifican por su tipo.
  vista: esImagen(tipoDe(archivo)) ? URL.createObjectURL(archivo) : null,
});
const liberar = (e) => e.vista && URL.revokeObjectURL(e.vista);

function etiquetaTipo(tipo) {
  if (esVideo(tipo)) return 'Video';
  if (tipo === 'application/pdf') return 'PDF';
  if (tipo.includes('zip')) return 'ZIP';
  return '3D';
}

/**
 * Archivos elegidos para subir, cada uno con su comentario. Quien la usa guarda la lista
 * (`seleccion`) y decide cuándo subirla; `progreso` es { clave, pct } del que va subiendo.
 */
export function SeleccionArchivos({ id, etiqueta, seleccion, alCambiar, deshabilitado, progreso, existentes = [] }) {
  const entrada = useRef(null);
  const [rechazados, setRechazados] = useState([]);

  // Libera las miniaturas de lo que se quitó de la lista y, al salir, de todo lo demás.
  const previa = useRef([]);
  useEffect(() => {
    const vigentes = new Set(seleccion.map((e) => e.clave));
    previa.current.filter((e) => !vigentes.has(e.clave)).forEach(liberar);
    previa.current = seleccion;
  }, [seleccion]);
  useEffect(() => () => previa.current.forEach(liberar), []);

  // `existentes`: tipos MIME de los archivos que el pedido ya tiene; cuentan para el límite.
  const agregar = (lista) => {
    const validos = [];
    const malos = [];
    for (const archivo of lista) {
      const motivo = motivoRechazo(archivo);
      if (motivo) malos.push(`${archivo.name}: ${motivo}.`);
      else validos.push(archivo);
    }
    const { caben, sobran } = repartirPorLimite(validos, [...existentes, ...seleccion.map((e) => tipoDe(e.archivo))]);
    for (const { archivo, motivo } of sobran) malos.push(`${archivo.name}: ${motivo}.`);
    setRechazados(malos);
    if (caben.length) alCambiar([...seleccion, ...caben.map(nuevoElemento)]);
    if (entrada.current) entrada.current.value = '';
  };
  const cambiarComentario = (clave, comentario) => alCambiar(seleccion.map((e) => (e.clave === clave ? { ...e, comentario } : e)));

  return (
    <div>
      <Form.Label htmlFor={id} className="d-block">{etiqueta}</Form.Label>
      <Form.Control
        id={id}
        ref={entrada}
        type="file"
        multiple
        accept={ACEPTA}
        disabled={deshabilitado}
        aria-describedby={`${id}-ayuda`}
        onChange={(e) => agregar([...e.target.files])}
      />
      <Form.Text id={`${id}-ayuda`}>
        {FORMATOS}. Hasta {MAX_MB} MB por archivo y {MAX_VIDEO_MB} MB por video.
      </Form.Text>

      {rechazados.length > 0 && (
        <Alert variant="warning" className="mt-2 mb-0" onClose={() => setRechazados([])} dismissible>
          No se agregaron:
          <ul className="mb-0">
            {rechazados.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Alert>
      )}

      {seleccion.length > 0 && (
        <ul className="seleccion-archivos list-unstyled mt-3 mb-0">
          {seleccion.map((e) => {
            const tipo = tipoDe(e.archivo);
            const idComentario = `${id}-comentario-${e.clave}`;
            return (
              <li key={e.clave}>
                {e.vista ? (
                  <img src={e.vista} alt="" className="miniatura" />
                ) : (
                  <span className="miniatura tipo" aria-hidden="true">{etiquetaTipo(tipo)}</span>
                )}
                <div className="cuerpo">
                  <div className="d-flex justify-content-between align-items-start gap-2">
                    <div className="text-break">
                      {e.archivo.name} <small className="texto-suave text-nowrap">{tamano(e.archivo.size)}</small>
                    </div>
                    <Button
                      size="sm"
                      variant="outline-secondary"
                      disabled={deshabilitado}
                      aria-label={`Quitar ${e.archivo.name}`}
                      onClick={() => alCambiar(seleccion.filter((x) => x.clave !== e.clave))}
                    >
                      Quitar
                    </Button>
                  </div>
                  <Form.Label htmlFor={idComentario} className="small texto-suave mt-2 mb-1">
                    Comentario sobre este archivo (opcional)
                  </Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    id={idComentario}
                    value={e.comentario}
                    maxLength={MAX_COMENTARIO}
                    disabled={deshabilitado}
                    placeholder={esVideo(tipo) ? 'Ej. Fíjense en la línea de la sonrisa al hablar.' : 'Ej. Color de referencia en los centrales.'}
                    onChange={(ev) => cambiarComentario(e.clave, ev.target.value)}
                  />
                  {progreso?.clave === e.clave && (
                    <ProgressBar className="mt-2" now={progreso.pct} aria-label={`Subiendo ${e.archivo.name}`} label={`${progreso.pct}%`} visuallyHidden />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

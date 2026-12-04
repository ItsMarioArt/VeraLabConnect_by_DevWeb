import { fechaHora } from '../formato.js';

export const PASOS = [
  { clave: 'RECIBIDO', nombre: 'Recibido' },
  { clave: 'EN_DISENO', nombre: 'En diseño' },
  { clave: 'EN_FABRICACION', nombre: 'En fabricación' },
  { clave: 'TERMINADO', nombre: 'Terminado' },
  { clave: 'ENTREGADO', nombre: 'Entregado' },
];

/** Hasta qué paso llegó el pedido. Un cancelado conserva el último paso alcanzado. */
export function pasoAlcanzado(estado, historial = []) {
  if (estado !== 'CANCELADO') return PASOS.findIndex((p) => p.clave === estado);
  const previos = historial.filter((h) => h.estado_nuevo.clave !== 'CANCELADO').map((h) => PASOS.findIndex((p) => p.clave === h.estado_nuevo.clave));
  return previos.length ? Math.max(...previos) : 0;
}

/** Guía compacta para listas: cinco muestras que se rellenan como una guía de colorimetría. */
export function GuiaEstados({ estado, nombre }) {
  const n = pasoAlcanzado(estado);
  const cancelado = estado === 'CANCELADO';
  return (
    <span className="d-inline-flex align-items-center gap-2">
      <span className={`guia${cancelado ? ' cancelada' : ''}`} aria-hidden="true">
        {PASOS.map((p, i) => (
          <span key={p.clave} data-paso={i + 1} className={`muestra${i <= n && !cancelado ? ' hecha' : ''}${i === n && !cancelado ? ' actual' : ''}`} />
        ))}
      </span>
      <span className={`estado-texto ${estado}`}>{nombre}</span>
    </span>
  );
}

/** Guía grande del detalle, con la fecha en que se alcanzó cada paso. */
export function GuiaEstadosGrande({ estado, historial }) {
  const n = pasoAlcanzado(estado, historial);
  const cancelado = estado === 'CANCELADO';
  const cuando = (clave) => historial.findLast((h) => h.estado_nuevo.clave === clave)?.creado_en;
  return (
    <div>
      <ol className="guia-grande list-unstyled m-0" aria-label="Avance del pedido">
        {PASOS.map((p, i) => {
          const hecho = i <= n;
          return (
            <li key={p.clave} className={`paso ${hecho ? '' : 'pendiente'}`} aria-current={i === n && !cancelado ? 'step' : undefined}>
              <span className={`guia${cancelado ? ' cancelada' : ''}`}>
                <span className={`muestra${hecho ? ' hecha' : ''}${i === n && !cancelado ? ' actual' : ''}`} data-paso={i + 1} />
              </span>
              <span className="nombre">{p.nombre}</span>
              <span className="cuando">{hecho && cuando(p.clave) ? fechaHora(cuando(p.clave)) : ''}</span>
            </li>
          );
        })}
      </ol>
      {cancelado && <p className="estado-texto CANCELADO mt-3 mb-0">Cancelado el {fechaHora(cuando('CANCELADO'))}</p>}
    </div>
  );
}

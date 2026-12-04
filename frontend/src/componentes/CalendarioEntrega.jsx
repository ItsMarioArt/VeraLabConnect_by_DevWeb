import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button, Spinner } from 'react-bootstrap';
import { api } from '../api.js';
import { hoy } from '../formato.js';

// Fechas como texto "AAAA-MM-DD"; se calculan a mediodía UTC para que ningún desfase cambie el día.
const aFecha = (texto) => new Date(`${texto}T12:00:00Z`);
const fmtMes = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const fmtDia = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
export const fechaLarga = (texto) => fmtDia.format(aFecha(texto));
/** "Diciembre de 2026": mayúscula solo al inicio. */
export const nombreMes = (mes) => {
  const texto = fmtMes.format(aFecha(`${mes}-15`));
  return texto[0].toUpperCase() + texto.slice(1);
};

export function diasDelMes(mes) {
  const [anio, m] = mes.split('-').map(Number);
  const total = new Date(Date.UTC(anio, m, 0)).getUTCDate();
  return Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
}
export function sumarMeses(mes, n) {
  const [anio, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(anio, m - 1 + n, 1)).toISOString().slice(0, 7);
}
/** 0 = lunes … 6 = domingo. */
export const diaDeLaSemana = (texto) => (aFecha(texto).getUTCDay() + 6) % 7;

const SEMANA = [
  ['L', 'lunes'],
  ['M', 'martes'],
  ['M', 'miércoles'],
  ['J', 'jueves'],
  ['V', 'viernes'],
  ['S', 'sábado'],
  ['D', 'domingo'],
];

/** Por qué no se puede elegir un día, o null si se puede. */
export function motivoBloqueo(dia, { minima, llenos, feriados = [] }) {
  if (diaDeLaSemana(dia) >= 5) return 'sin entregas en fin de semana';
  const feriado = feriados.find((f) => f.fecha === dia);
  if (feriado) return `feriado: ${feriado.nombre}`;
  if (!minima || dia < minima) return 'antes de la primera fecha posible';
  if (llenos.includes(dia)) return 'sin cupo';
  return null;
}

/**
 * Calendario de la fecha de entrega. Pregunta al servidor la primera fecha posible y los días
 * sin cupo del mes que se ve; con `pedidoId` (edición) cuenta desde el ingreso de ese pedido.
 */
export function CalendarioEntrega({ id, valor, alCambiar, pedidoId, invalido, deshabilitado, describedBy }) {
  const [mes, setMes] = useState(() => (valor || hoy()).slice(0, 7));
  const dias = diasDelMes(mes);
  const agenda = useQuery({
    queryKey: ['agenda', mes, pedidoId ?? null],
    queryFn: () => api('/pedidos/agenda', { consulta: { desde: dias[0], hasta: dias.at(-1), pedido_id: pedidoId } }),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const minima = agenda.data?.minima;
  const llenos = agenda.data?.llenos ?? [];
  const feriados = (agenda.data?.feriados ?? []).filter((f) => f.fecha.startsWith(mes));

  // Sin fecha elegida, abre en el mes de la primera fecha posible.
  const [ubicado, setUbicado] = useState(Boolean(valor));
  useEffect(() => {
    if (!ubicado && minima) {
      setUbicado(true);
      if (minima.slice(0, 7) > mes) setMes(minima.slice(0, 7));
    }
  }, [ubicado, minima, mes]);

  const huecos = diaDeLaSemana(dias[0]);
  const celdas = [...Array(huecos).fill(null), ...dias];
  const semanas = Array.from({ length: Math.ceil(celdas.length / 7) }, (_, i) => celdas.slice(i * 7, i * 7 + 7));
  const hoyTexto = hoy();

  return (
    <div id={id} role="group" aria-labelledby={`${id}-etiqueta`} aria-describedby={describedBy} className={`calendario${invalido ? ' is-invalid' : ''}`}>
      <div className="d-flex align-items-center justify-content-between mb-2">
        <Button size="sm" variant="outline-secondary" aria-label="Mes anterior" disabled={deshabilitado || (minima && mes <= minima.slice(0, 7))} onClick={() => setMes(sumarMeses(mes, -1))}>
          ‹
        </Button>
        <strong aria-live="polite">
          {nombreMes(mes)}
          {agenda.isFetching && <Spinner size="sm" className="ms-2" aria-label="Cargando días disponibles" />}
        </strong>
        <Button size="sm" variant="outline-secondary" aria-label="Mes siguiente" disabled={deshabilitado} onClick={() => setMes(sumarMeses(mes, 1))}>
          ›
        </Button>
      </div>
      <table className="w-100">
        <thead>
          <tr>
            {SEMANA.map(([corto, largo]) => (
              <th key={largo} scope="col" abbr={largo}>{corto}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {semanas.map((semana) => (
            <tr key={semana.find(Boolean)}>
              {semana.map((dia, i) => {
                if (!dia) return <td key={`hueco-${i}`} />;
                const motivo = motivoBloqueo(dia, { minima, llenos, feriados });
                const elegido = dia === valor;
                return (
                  <td key={dia}>
                    <button
                      type="button"
                      className={['dia', motivo === 'sin cupo' && 'lleno', motivo?.startsWith('feriado') && 'feriado', elegido && 'elegido'].filter(Boolean).join(' ')}
                      disabled={deshabilitado || Boolean(motivo)}
                      aria-pressed={elegido}
                      aria-current={dia === hoyTexto ? 'date' : undefined}
                      aria-label={`${fechaLarga(dia)}${motivo ? `, ${motivo}` : ''}`}
                      title={motivo ? motivo[0].toUpperCase() + motivo.slice(1) : undefined}
                      onClick={() => alCambiar(dia)}
                    >
                      {Number(dia.slice(8))}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {feriados.length > 0 && (
        <p className="small texto-suave mb-0 mt-2">
          {feriados.map((f) => `Feriado el ${fechaLarga(f.fecha)}: ${f.nombre}.`).join(' ')}
        </p>
      )}
      <p className="small mb-0 mt-2" aria-live="polite">
        {valor ? <>Entrega el <strong>{fechaLarga(valor)}</strong>.</> : 'Elige un día disponible.'}
      </p>
    </div>
  );
}

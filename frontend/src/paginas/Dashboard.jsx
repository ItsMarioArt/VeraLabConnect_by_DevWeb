import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonGroup, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, POLLING_MS } from '../api.js';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';
import { dinero, hoy, inicioDeMes } from '../formato.js';

// Validada con el script de dataviz (claro, sobre blanco): croma, CVD ≥ 8 y contraste ≥ 3:1.
// Orden fijo: el color sigue a la serie, nunca a su posición.
const SERIES = [
  { clave: 'ingresos', nombre: 'Ingresos', color: '#3A87B8' },
  { clave: 'costos', nombre: 'Costos de producción', color: '#C2506B' },
  { clave: 'gastos', nombre: 'Gastos', color: '#B88A1A' },
];
const TINTA = '#1D2733';
const TINTA_SUAVE = '#5B6573';
const REJILLA = '#ECE9E2';

const NOMBRE_MES = new Intl.DateTimeFormat('es-MX', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const mes = (aaaamm) => NOMBRE_MES.format(new Date(`${aaaamm}-01T12:00:00Z`));
const compacto = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });

function rangoPreset(preset) {
  const h = hoy();
  if (preset === 'mes') return { desde: inicioDeMes(), hasta: h };
  if (preset === 'anio') return { desde: `${h.slice(0, 4)}-01-01`, hasta: h };
  const d = new Date(`${h}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 5, 1);
  return { desde: d.toISOString().slice(0, 10), hasta: h };
}

/** Tooltip con tintas de texto; el color de la serie va solo en la muestra. */
function Globo({ active, payload, label, formatoEtiqueta = (x) => x }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="panel py-2 px-3 shadow-sm" style={{ color: TINTA }}>
      <div className="fw-bold mb-1">{formatoEtiqueta(label)}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="d-flex align-items-center gap-2 small">
          <span style={{ width: 10, height: 10, borderRadius: 2, background: p.color ?? p.fill, display: 'inline-block' }} />
          <span>{p.name}</span>
          <span className="ms-auto cifra fw-bold">{p.dataKey === 'total' ? p.value : dinero(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Dashboard() {
  const [rango, setRango] = useState(rangoPreset('mes'));
  const [preset, setPreset] = useState('mes');
  const [verTabla, setVerTabla] = useState(false);
  const { data, error, isPending } = useQuery({
    queryKey: ['dashboard', rango],
    queryFn: () => api('/dashboard', { consulta: rango }),
    refetchInterval: POLLING_MS,
    placeholderData: keepPreviousData,
  });
  const elegir = (p) => {
    setPreset(p);
    setRango(rangoPreset(p));
  };
  const porMes = data?.por_mes.map((m) => ({ mes: m.mes, ingresos: Number(m.ingresos), costos: Number(m.costos), gastos: Number(m.gastos) })) ?? [];
  const porConsultorio = data?.por_consultorio.map((c) => ({ nombre: c.nombre, ingresos: Number(c.ingresos) })) ?? [];
  const utilidadNegativa = data && Number(data.totales.utilidad) < 0;

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Resumen financiero</h1>
          <p>Calculado solo con movimientos vigentes; los anulados no cuentan.</p>
        </div>
      </div>

      {/* Filtros en una sola fila, encima de todo lo que afectan. */}
      <Form className="d-flex flex-wrap align-items-end gap-2 mb-4" onSubmit={(e) => e.preventDefault()}>
        <ButtonGroup aria-label="Periodo">
          {[['mes', 'Este mes'], ['seis', 'Últimos 6 meses'], ['anio', 'Este año']].map(([v, t]) => (
            <Button key={v} variant={preset === v ? 'primary' : 'outline-secondary'} onClick={() => elegir(v)} aria-pressed={preset === v}>{t}</Button>
          ))}
        </ButtonGroup>
        <div>
          <Form.Label htmlFor="desde" className="small mb-0">Desde</Form.Label>
          <Form.Control id="desde" type="date" value={rango.desde} max={rango.hasta}
            onChange={(e) => { setPreset(''); setRango({ ...rango, desde: e.target.value }); }} />
        </div>
        <div>
          <Form.Label htmlFor="hasta" className="small mb-0">Hasta</Form.Label>
          <Form.Control id="hasta" type="date" value={rango.hasta} min={rango.desde}
            onChange={(e) => { setPreset(''); setRango({ ...rango, hasta: e.target.value }); }} />
        </div>
      </Form>

      <ErrorAlerta error={error} />
      {isPending ? (
        <div className="vacio"><Spinner size="sm" /> Calculando…</div>
      ) : data && (
        <>
          <div className="cifras mb-4">
            <div className="panel"><span>Ingresos</span><strong>{dinero(data.totales.ingresos)}</strong></div>
            <div className="panel"><span>Costos de producción</span><strong>{dinero(data.totales.costos)}</strong></div>
            <div className="panel"><span>Gastos</span><strong>{dinero(data.totales.gastos)}</strong></div>
            <div className="panel utilidad">
              <span>Utilidad</span>
              <strong style={{ color: utilidadNegativa ? 'var(--peligro)' : undefined }}>{dinero(data.totales.utilidad)}</strong>
              <span className="small">{utilidadNegativa ? 'Pérdida en el periodo' : `${data.pedidos.entregados_en_rango} pedidos entregados`}</span>
            </div>
          </div>

          <section className="panel mb-4">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="mb-0">Por mes</h2>
              <Button variant="link" size="sm" onClick={() => setVerTabla(!verTabla)} aria-expanded={verTabla}>
                {verTabla ? 'Ver gráfica' : 'Ver como tabla'}
              </Button>
            </div>
            {!porMes.length ? (
              <p className="texto-suave mb-0">No hay movimientos en este periodo.</p>
            ) : verTabla ? (
              <Table size="sm" responsive className="mb-0">
                <thead><tr><th>Mes</th>{SERIES.map((s) => <th key={s.clave} className="text-end">{s.nombre}</th>)}</tr></thead>
                <tbody>
                  {data.por_mes.map((m) => (
                    <tr key={m.mes}><td>{mes(m.mes)}</td>{SERIES.map((s) => <td key={s.clave} className="text-end cifra">{dinero(m[s.clave])}</td>)}</tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <div style={{ height: 300 }} role="img" aria-label="Ingresos, costos y gastos por mes. Usa Ver como tabla para leer las cifras.">
                <ResponsiveContainer>
                  <BarChart data={porMes} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={REJILLA} />
                    <XAxis dataKey="mes" tickFormatter={mes} tick={{ fill: TINTA_SUAVE }} axisLine={{ stroke: REJILLA }} tickLine={false} />
                    <YAxis tickFormatter={(v) => `$${compacto.format(v)}`} tick={{ fill: TINTA_SUAVE }} axisLine={false} tickLine={false} width={64} />
                    <Tooltip content={<Globo formatoEtiqueta={mes} />} cursor={{ fill: 'rgba(27,68,118,0.06)' }} />
                    <Legend iconType="square" itemSorter={null} wrapperStyle={{ color: TINTA }} formatter={(v) => <span style={{ color: TINTA }}>{v}</span>} />
                    {SERIES.map((s) => (
                      <Bar key={s.clave} dataKey={s.clave} name={s.nombre} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={28} stroke="#fff" strokeWidth={2} isAnimationActive={false} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <Row className="g-4">
            <Col lg={7}>
              <section className="panel h-100">
                <h2>Ingresos por consultorio</h2>
                {!porConsultorio.length ? (
                  <p className="texto-suave mb-0">Aún no hay entregas en este periodo.</p>
                ) : (
                  <div style={{ height: Math.max(160, porConsultorio.length * 40) }} role="img" aria-label="Ingresos por consultorio">
                    <ResponsiveContainer>
                      <BarChart data={porConsultorio} layout="vertical" margin={{ left: 8, right: 72 }} barCategoryGap="30%">
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="nombre" width={140} tick={{ fill: TINTA }} axisLine={false} tickLine={false} />
                        <Tooltip content={<Globo />} cursor={{ fill: 'rgba(27,68,118,0.06)' }} />
                        <Bar dataKey="ingresos" name="Ingresos" fill={SERIES[0].color} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}
                          label={{ position: 'right', fill: TINTA, formatter: (v) => dinero(v), fontSize: 13 }} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            </Col>
            <Col lg={5}>
              <section className="panel h-100">
                <h2>Pedidos por estado</h2>
                <p className="texto-suave small">Todos los pedidos, sin importar el periodo.</p>
                <Table size="sm" className="mb-0">
                  <tbody>
                    {data.pedidos.por_estado.map((e) => (
                      <tr key={e.clave}><td>{e.nombre}</td><td className="text-end cifra fw-bold">{e.total}</td></tr>
                    ))}
                  </tbody>
                </Table>
              </section>
            </Col>
          </Row>

          {data.por_categoria.length > 0 && (
            <section className="panel mt-4">
              <h2>Por categoría</h2>
              <Table size="sm" responsive className="mb-0">
                <tbody>
                  {data.por_categoria.map((c) => (
                    <tr key={`${c.categoria_id}-${c.tipo}`}><td>{c.nombre}</td><td className="texto-suave">{SERIES.find((s) => s.clave === { INGRESO: 'ingresos', COSTO_PRODUCCION: 'costos', GASTO: 'gastos' }[c.tipo])?.nombre}</td><td className="text-end cifra">{dinero(c.total)}</td></tr>
                  ))}
                </tbody>
              </Table>
            </section>
          )}
        </>
      )}
    </>
  );
}

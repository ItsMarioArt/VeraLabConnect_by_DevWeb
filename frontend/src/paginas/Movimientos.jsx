import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Col, Form, Modal, Pagination, Row, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router';
import { api } from '../api.js';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';
import { dinero, fecha, hoy, inicioDeMes } from '../formato.js';

const TIPOS = { INGRESO: 'Ingreso', COSTO_PRODUCCION: 'Costo de producción', GASTO: 'Gasto' };
const MONTO = /^\d{1,10}(\.\d{1,2})?$/;

export function Movimientos() {
  const cliente = useQueryClient();
  const [filtros, setFiltros] = useState({ desde: inicioDeMes(), hasta: hoy(), tipo: '', incluir_anulados: 'false', pagina: 1 });
  const [nuevo, setNuevo] = useState(false);
  const [anular, setAnular] = useState(null);
  const { data, error, isPending } = useQuery({
    queryKey: ['movimientos', filtros],
    queryFn: () => api('/movimientos', { consulta: { ...filtros, por_pagina: 50 } }),
    placeholderData: keepPreviousData,
  });
  const cambiar = (k, v) => setFiltros({ ...filtros, [k]: v, ...(k !== 'pagina' ? { pagina: 1 } : {}) });
  const listo = () => {
    cliente.invalidateQueries({ queryKey: ['movimientos'] });
    cliente.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const paginas = data ? Math.max(1, Math.ceil(data.total / data.por_pagina)) : 1;

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Movimientos</h1>
          <p>Ingresos y costos de pedidos entregados, más los ingresos y gastos que registres. Nada se borra: para corregir, anula y registra el correcto.</p>
        </div>
        <Button onClick={() => setNuevo(true)}>Registrar movimiento</Button>
      </div>

      <Form className="d-flex flex-wrap align-items-end gap-2 mb-3" onSubmit={(e) => e.preventDefault()}>
        <div>
          <Form.Label htmlFor="f-desde" className="small mb-0">Desde</Form.Label>
          <Form.Control id="f-desde" type="date" value={filtros.desde} max={filtros.hasta} onChange={(e) => cambiar('desde', e.target.value)} />
        </div>
        <div>
          <Form.Label htmlFor="f-hasta" className="small mb-0">Hasta</Form.Label>
          <Form.Control id="f-hasta" type="date" value={filtros.hasta} min={filtros.desde} onChange={(e) => cambiar('hasta', e.target.value)} />
        </div>
        <Form.Select aria-label="Tipo" value={filtros.tipo} onChange={(e) => cambiar('tipo', e.target.value)} style={{ maxWidth: '14rem' }}>
          <option value="">Todos los tipos</option>
          {Object.entries(TIPOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </Form.Select>
        <Form.Check type="switch" id="anulados" label="Mostrar anulados" className="mb-2"
          checked={filtros.incluir_anulados === 'true'} onChange={(e) => cambiar('incluir_anulados', String(e.target.checked))} />
      </Form>

      <ErrorAlerta error={error} />
      <div className="tabla-vl">
        {isPending ? (
          <div className="vacio"><Spinner size="sm" /> Cargando…</div>
        ) : !data.movimientos.length ? (
          <div className="vacio"><strong>Sin movimientos en este periodo</strong>Cambia las fechas o registra un ingreso o un gasto.</div>
        ) : (
          <Table responsive className="mb-0">
            <thead>
              <tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Tipo</th><th className="text-end">Monto</th><th /></tr>
            </thead>
            <tbody>
              {data.movimientos.map((m) => (
                <tr key={m.id} className={m.vigente ? '' : 'texto-suave'}>
                  <td className="text-nowrap">{fecha(m.fecha)}</td>
                  <td>
                    {m.concepto}
                    {m.pedido && <div className="small"><Link to={`/pedidos/${m.pedido.id}`}>{m.folio_pedido}</Link> de {m.pedido.consultorio.nombre}</div>}
                    {!m.vigente && <div className="small">Anulado: {m.motivo_anulacion}</div>}
                    {m.reemplaza_a_id && <div className="small texto-suave">Corrige un movimiento anulado</div>}
                  </td>
                  <td>{m.categoria.nombre}</td>
                  <td>{TIPOS[m.tipo]}</td>
                  <td className={`text-end cifra ${m.vigente ? 'fw-bold' : 'text-decoration-line-through'}`}>
                    {m.tipo === 'INGRESO' ? '' : '−'}{dinero(m.monto)}
                  </td>
                  <td className="text-end">
                    {m.vigente ? <Button size="sm" variant="outline-secondary" onClick={() => setAnular(m)}>Anular</Button> : <Badge bg="secondary">Anulado</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      {paginas > 1 && (
        <Pagination className="mt-3">
          <Pagination.Prev disabled={filtros.pagina <= 1} onClick={() => cambiar('pagina', filtros.pagina - 1)}>Anterior</Pagination.Prev>
          <Pagination.Item active>{filtros.pagina} de {paginas}</Pagination.Item>
          <Pagination.Next disabled={filtros.pagina >= paginas} onClick={() => cambiar('pagina', filtros.pagina + 1)}>Siguiente</Pagination.Next>
        </Pagination>
      )}

      {nuevo && <NuevoMovimiento alCerrar={() => setNuevo(false)} alGuardar={listo} />}
      {anular && <AnularMovimiento movimiento={anular} alCerrar={() => setAnular(null)} alGuardar={listo} />}
    </>
  );
}

function NuevoMovimiento({ alCerrar, alGuardar }) {
  const [d, setD] = useState({ tipo: 'GASTO', categoria_id: '', monto: '', concepto: '', fecha: hoy() });
  const categorias = useQuery({ queryKey: ['categorias'], queryFn: () => api('/categorias-movimiento') });
  const guardar = useMutation({
    mutationFn: () => api('/movimientos', { metodo: 'POST', cuerpo: { ...d, categoria_id: Number(d.categoria_id) } }),
    onSuccess: () => { alGuardar(); alCerrar(); },
  });
  const opciones = categorias.data?.categorias.filter((c) => c.tipo === d.tipo && c.activo && !c.es_sistema) ?? [];
  const valido = d.categoria_id && MONTO.test(d.monto) && Number(d.monto) > 0 && d.concepto.trim().length >= 3 && d.fecha;

  return (
    <Modal show onHide={alCerrar} centered>
      <Form onSubmit={(e) => { e.preventDefault(); guardar.mutate(); }}>
        <Modal.Header closeButton><Modal.Title as="h2">Registrar movimiento</Modal.Title></Modal.Header>
        <Modal.Body>
          <ErrorAlerta error={guardar.error} />
          <div className="mb-3">
            <Form.Check inline type="radio" id="t-gasto" label="Gasto" checked={d.tipo === 'GASTO'} onChange={() => setD({ ...d, tipo: 'GASTO', categoria_id: '' })} />
            <Form.Check inline type="radio" id="t-ingreso" label="Ingreso" checked={d.tipo === 'INGRESO'} onChange={() => setD({ ...d, tipo: 'INGRESO', categoria_id: '' })} />
          </div>
          <Row className="g-3">
            <Col sm={6}>
              <Form.Label htmlFor="m-categoria">Categoría</Form.Label>
              <Form.Select id="m-categoria" value={d.categoria_id} onChange={(e) => setD({ ...d, categoria_id: e.target.value })}>
                <option value="">Elige una categoría</option>
                {opciones.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </Form.Select>
            </Col>
            <Col sm={6}>
              <Form.Label htmlFor="m-fecha">Fecha</Form.Label>
              <Form.Control id="m-fecha" type="date" value={d.fecha} max={hoy()} onChange={(e) => setD({ ...d, fecha: e.target.value })} />
            </Col>
            <Col sm={6}>
              <Form.Label htmlFor="m-monto">Monto</Form.Label>
              <Form.Control id="m-monto" inputMode="decimal" placeholder="0.00" value={d.monto} isInvalid={!!d.monto && !MONTO.test(d.monto)}
                onChange={(e) => setD({ ...d, monto: e.target.value.trim() })} />
              <Form.Control.Feedback type="invalid">Usa números con hasta dos decimales, sin comas.</Form.Control.Feedback>
            </Col>
            <Col xs={12}>
              <Form.Label htmlFor="m-concepto">Concepto</Form.Label>
              <Form.Control id="m-concepto" value={d.concepto} maxLength={255} onChange={(e) => setD({ ...d, concepto: e.target.value })} />
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={alCerrar}>Cancelar</Button>
          <Button type="submit" disabled={!valido || guardar.isPending}>Registrar movimiento</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

function AnularMovimiento({ movimiento, alCerrar, alGuardar }) {
  const [motivo, setMotivo] = useState('');
  const [corregir, setCorregir] = useState(true);
  const [monto, setMonto] = useState(movimiento.monto);
  const anular = useMutation({
    mutationFn: () => api(`/movimientos/${movimiento.id}/anular`, { metodo: 'POST', cuerpo: { motivo, ...(corregir ? { reemplazo: { monto } } : {}) } }),
    onSuccess: () => { alGuardar(); alCerrar(); },
  });
  const valido = motivo.trim().length >= 3 && (!corregir || (MONTO.test(monto) && Number(monto) > 0));

  return (
    <Modal show onHide={alCerrar} centered>
      <Form onSubmit={(e) => { e.preventDefault(); anular.mutate(); }}>
        <Modal.Header closeButton><Modal.Title as="h2">Anular movimiento</Modal.Title></Modal.Header>
        <Modal.Body>
          <p>{movimiento.concepto}: <strong className="cifra">{dinero(movimiento.monto)}</strong>. El original se conserva marcado como anulado y deja de contar en el resumen.</p>
          <ErrorAlerta error={anular.error} />
          <Form.Label htmlFor="a-motivo">Motivo</Form.Label>
          <Form.Control id="a-motivo" as="textarea" rows={2} value={motivo} maxLength={255} onChange={(e) => setMotivo(e.target.value)} className="mb-3" />
          <Form.Check type="switch" id="a-corregir" label="Registrar el monto correcto" checked={corregir} onChange={(e) => setCorregir(e.target.checked)} />
          {corregir && (
            <div className="mt-2">
              <Form.Label htmlFor="a-monto">Monto correcto</Form.Label>
              <Form.Control id="a-monto" inputMode="decimal" value={monto} isInvalid={!MONTO.test(monto)} onChange={(e) => setMonto(e.target.value.trim())} />
              <Form.Control.Feedback type="invalid">Usa números con hasta dos decimales, sin comas.</Form.Control.Feedback>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={alCerrar}>Cancelar</Button>
          <Button type="submit" variant="danger" disabled={!valido || anular.isPending}>{corregir ? 'Anular y registrar corrección' : 'Anular movimiento'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

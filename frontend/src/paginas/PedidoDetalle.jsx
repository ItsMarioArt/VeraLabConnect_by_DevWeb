import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Button, Col, Form, Modal, Row, Spinner } from 'react-bootstrap';
import { Link, useLocation, useParams } from 'react-router';
import { api, POLLING_MS } from '../api.js';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';
import { errorDelServidor } from '../componentes/formulario.js';
import { FormularioPedido, textoPiezas } from '../componentes/FormularioPedido.jsx';
import { GuiaEstadosGrande } from '../componentes/GuiaEstados.jsx';
import { Archivos, cuantosArchivos } from '../componentes/Archivos.jsx';
import { dinero, fechaHora, fechaSolo } from '../formato.js';
import { esAdmin, useSesion } from '../sesion.js';

// Mismo orden que el servidor: solo hacia adelante y ENTREGADO solo desde TERMINADO.
const SIGUIENTES = {
  RECIBIDO: ['EN_DISENO', 'EN_FABRICACION', 'TERMINADO'],
  EN_DISENO: ['EN_FABRICACION', 'TERMINADO'],
  EN_FABRICACION: ['TERMINADO'],
  TERMINADO: ['ENTREGADO'],
};
const NOMBRES = { EN_DISENO: 'En diseño', EN_FABRICACION: 'En fabricación', TERMINADO: 'Terminado', ENTREGADO: 'Entregado' };

/** Resultado de crear el pedido y subir sus archivos, al llegar desde Nuevo pedido. */
function AvisoDeAlta({ llegada }) {
  if (!llegada?.aviso) return null;
  const { aviso, subidos = 0, fallidos = [] } = llegada;
  if (fallidos.length) {
    return (
      <Alert variant="warning">
        {aviso} {subidos > 0 && `Se adjuntaron ${cuantosArchivos(subidos)}. `}
        {fallidos.length === 1
          ? 'Este archivo no se pudo subir; vuelve a adjuntarlo en Archivos:'
          : 'Estos archivos no se pudieron subir; vuelve a adjuntarlos en Archivos:'}
        <ul className="mb-0">
          {fallidos.map((f) => (
            <li key={f.nombre}>{f.nombre}: {f.mensaje}</li>
          ))}
        </ul>
      </Alert>
    );
  }
  return (
    <Alert variant="success">
      {aviso} {subidos > 0 ? `Se adjuntaron ${cuantosArchivos(subidos)}.` : 'Puedes adjuntar archivos cuando quieras.'}
    </Alert>
  );
}

export function PedidoDetalle() {
  const { id } = useParams();
  const llegada = useLocation().state;
  const { data: usuario } = useSesion();
  const admin = esAdmin(usuario);
  const cliente = useQueryClient();
  const [editando, setEditando] = useState(false);
  const [cancelando, setCancelando] = useState(false);

  const { data, error, isPending } = useQuery({
    queryKey: ['pedido', id],
    queryFn: () => api(`/pedidos/${id}`),
    refetchInterval: editando ? false : POLLING_MS,
  });
  const refrescar = (pedido) => {
    if (pedido) cliente.setQueryData(['pedido', id], (prev) => ({ pedido: { ...prev.pedido, ...pedido } }));
    cliente.invalidateQueries({ queryKey: ['pedido', id] });
    cliente.invalidateQueries({ queryKey: ['pedidos'] });
  };
  const editar = useMutation({ mutationFn: (cuerpo) => api(`/pedidos/${id}`, { metodo: 'PATCH', cuerpo }) });

  if (isPending) return <div className="vacio"><Spinner size="sm" /> Cargando pedido…</div>;
  if (error) {
    return (
      <>
        <ErrorAlerta error={error} />
        <Link to="/pedidos">Volver a pedidos</Link>
      </>
    );
  }

  const p = data.pedido;
  const recibido = p.estado.clave === 'RECIBIDO';
  const cerrado = ['ENTREGADO', 'CANCELADO'].includes(p.estado.clave);

  return (
    <>
      <div className="encabezado">
        <div>
          <Link to="/pedidos" className="small">Pedidos</Link>
          <h1>{p.paciente}</h1>
          <p>Pedido {p.folio}: {p.tipo_protesis.nombre}{admin && ` para ${p.consultorio.nombre}`}. Enviado el {fechaHora(p.creado_en)} por {p.creado_por.nombre}.</p>
        </div>
        {recibido && !editando && (
          <div className="d-flex gap-2">
            <Button variant="outline-secondary" onClick={() => setEditando(true)}>Editar pedido</Button>
            <Button variant="outline-danger" onClick={() => setCancelando(true)}>Cancelar pedido</Button>
          </div>
        )}
      </div>
      <AvisoDeAlta llegada={llegada} />

      <section className="panel mb-4" aria-labelledby="titulo-avance">
        <h2 id="titulo-avance" className="visually-hidden">Avance</h2>
        <GuiaEstadosGrande estado={p.estado.clave} historial={p.historial} />
        {p.estado.clave === 'CANCELADO' && p.motivo_cancelacion && <p className="mt-1 mb-0">Motivo: {p.motivo_cancelacion}</p>}
      </section>

      {editando ? (
        <FormularioPedido
          edicion
          pedidoId={p.id}
          inicial={{
            tipo_protesis_id: String(p.tipo_protesis.id),
            paciente: p.paciente,
            piezas: p.piezas,
            arcada_total: p.arcada_total ?? '',
            color: p.color ?? '',
            material: p.material ?? '',
            indicaciones: p.indicaciones ?? '',
            fecha_entrega_solicitada: p.fecha_entrega_solicitada?.slice(0, 10) ?? '',
          }}
          guardando={editar.isPending}
          error={editar.error}
          alCancelar={() => setEditando(false)}
          alGuardar={(cuerpo, setError) =>
            editar.mutate(cuerpo, {
              onSuccess: ({ pedido }) => {
                refrescar(pedido);
                setEditando(false);
              },
              onError: (e) => errorDelServidor(e, setError),
            })
          }
        />
      ) : (
        <Row className="g-4">
          <Col lg={7}>
            <section className="panel mb-4" aria-labelledby="titulo-datos">
              <h2 id="titulo-datos" className="mb-3">Datos del trabajo</h2>
              <dl className="row dato mb-0">
                <div className="col-sm-4"><dt>Piezas</dt><dd>{textoPiezas(p)}</dd></div>
                <div className="col-sm-4"><dt>Color</dt><dd>{p.color || '—'}</dd></div>
                <div className="col-sm-4"><dt>Material</dt><dd>{p.material || '—'}</dd></div>
                <div className="col-sm-4"><dt>Entrega solicitada</dt><dd>{fechaSolo(p.fecha_entrega_solicitada)}</dd></div>
                <div className="col-sm-4"><dt>Precio</dt><dd className="cifra">{dinero(p.precio_venta)}</dd></div>
                {admin && <div className="col-sm-4"><dt>Costo de producción</dt><dd className="cifra">{dinero(p.costo_produccion)}</dd></div>}
                <div className="col-12"><dt>Indicaciones</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{p.indicaciones || 'Sin indicaciones.'}</dd></div>
              </dl>
            </section>
            <Archivos pedido={p} usuario={usuario} cerrado={cerrado} alCambiar={() => refrescar()} />
          </Col>
          <Col lg={5}>
            {admin && !cerrado && <AccionesAdmin pedido={p} alCambiar={refrescar} />}
            <section className="panel">
              <h2 className="mb-3">Historial</h2>
              <ol className="list-unstyled m-0">
                {[...p.historial].reverse().map((h) => (
                  <li key={h.id} className="mb-3">
                    <div className="fw-bold">{h.estado_nuevo.nombre}</div>
                    <div className="small texto-suave">{fechaHora(h.creado_en)}, por {h.usuario.nombre}</div>
                    {h.comentario && <div className="small">{h.comentario}</div>}
                  </li>
                ))}
              </ol>
            </section>
          </Col>
        </Row>
      )}

      <Cancelar pedido={p} mostrar={cancelando} alCerrar={() => setCancelando(false)} alCancelar={refrescar} />
    </>
  );
}

function AccionesAdmin({ pedido, alCambiar }) {
  const opciones = SIGUIENTES[pedido.estado.clave] ?? [];
  const [estado, setEstado] = useState(opciones[0] ?? '');
  const [comentario, setComentario] = useState('');
  const [precios, setPrecios] = useState({ precio_venta: pedido.precio_venta ?? '', costo_produccion: pedido.costo_produccion ?? '' });
  const avanzar = useMutation({
    mutationFn: () => api(`/pedidos/${pedido.id}/estado`, { metodo: 'POST', cuerpo: { estado, comentario } }),
    onSuccess: ({ pedido: p }) => {
      setComentario('');
      setEstado(SIGUIENTES[p.estado.clave]?.[0] ?? '');
      alCambiar(p);
    },
  });
  const guardarPrecios = useMutation({
    mutationFn: () =>
      api(`/pedidos/${pedido.id}/precios`, {
        metodo: 'PATCH',
        cuerpo: { precio_venta: precios.precio_venta || null, costo_produccion: precios.costo_produccion || null },
      }),
    onSuccess: ({ pedido: p }) => alCambiar(p),
  });
  const entrega = estado === 'ENTREGADO';

  return (
    <section className="panel mb-4">
      <h2 className="mb-3">Laboratorio</h2>
      <Form
        onSubmit={(e) => {
          e.preventDefault();
          guardarPrecios.mutate();
        }}
        className="mb-4"
      >
        <Row className="g-2 align-items-end">
          <Col sm={6}>
            <Form.Label htmlFor="precio_venta">Precio de venta</Form.Label>
            <Form.Control id="precio_venta" inputMode="decimal" placeholder="0.00" value={precios.precio_venta}
              onChange={(e) => setPrecios({ ...precios, precio_venta: e.target.value })} />
          </Col>
          <Col sm={6}>
            <Form.Label htmlFor="costo_produccion">Costo de producción</Form.Label>
            <Form.Control id="costo_produccion" inputMode="decimal" placeholder="0.00" value={precios.costo_produccion}
              onChange={(e) => setPrecios({ ...precios, costo_produccion: e.target.value })} />
          </Col>
        </Row>
        <ErrorAlerta error={guardarPrecios.error} className="mt-2 mb-0" />
        <Button type="submit" variant="outline-primary" size="sm" className="mt-2" disabled={guardarPrecios.isPending}>
          {guardarPrecios.isSuccess && !guardarPrecios.isPending ? 'Precios guardados' : 'Guardar precios'}
        </Button>
      </Form>

      {opciones.length > 0 && (
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            avanzar.mutate();
          }}
        >
          <Form.Label htmlFor="nuevo-estado">Mover a</Form.Label>
          <Form.Select id="nuevo-estado" value={estado} onChange={(e) => setEstado(e.target.value)} className="mb-2">
            {opciones.map((o) => <option key={o} value={o}>{NOMBRES[o]}</option>)}
          </Form.Select>
          <Form.Control as="textarea" rows={2} placeholder="Comentario para el consultorio (opcional)" aria-label="Comentario"
            value={comentario} maxLength={500} onChange={(e) => setComentario(e.target.value)} className="mb-2" />
          {entrega && (
            <p className="small texto-suave">
              Al entregar se registran el ingreso por {dinero(pedido.precio_venta)} y el costo por {dinero(pedido.costo_produccion)}. Después ya no se pueden cambiar los precios del pedido.
            </p>
          )}
          <ErrorAlerta error={avanzar.error} />
          <Button type="submit" disabled={avanzar.isPending || !estado}>
            {avanzar.isPending ? 'Guardando…' : entrega ? 'Registrar entrega' : `Mover a ${NOMBRES[estado]}`}
          </Button>
        </Form>
      )}
    </section>
  );
}

function Cancelar({ pedido, mostrar, alCerrar, alCancelar }) {
  const [motivo, setMotivo] = useState('');
  const cancelar = useMutation({
    mutationFn: () => api(`/pedidos/${pedido.id}/cancelar`, { metodo: 'POST', cuerpo: { motivo } }),
    onSuccess: ({ pedido: p }) => {
      alCancelar(p);
      alCerrar();
    },
  });
  return (
    <Modal show={mostrar} onHide={alCerrar} centered>
      <Form
        onSubmit={(e) => {
          e.preventDefault();
          cancelar.mutate();
        }}
      >
        <Modal.Header closeButton><Modal.Title as="h2">Cancelar {pedido.folio}</Modal.Title></Modal.Header>
        <Modal.Body>
          <p>El laboratorio dejará de trabajar en este pedido. No se puede deshacer.</p>
          <Form.Label htmlFor="motivo">Motivo</Form.Label>
          <Form.Control id="motivo" as="textarea" rows={3} value={motivo} maxLength={255} required minLength={3}
            onChange={(e) => setMotivo(e.target.value)} />
          <ErrorAlerta error={cancelar.error} className="mt-3 mb-0" />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={alCerrar}>Conservar pedido</Button>
          <Button type="submit" variant="danger" disabled={cancelar.isPending || motivo.trim().length < 3}>Cancelar pedido</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

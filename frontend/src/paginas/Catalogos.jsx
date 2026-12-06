import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Col, Form, Modal, Row, Table } from 'react-bootstrap';
import { api } from '../api.js';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';

const TIPOS_MOV = { INGRESO: 'Ingreso', GASTO: 'Gasto', COSTO_PRODUCCION: 'Costo de producción' };

export function Catalogos() {
  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Catálogos</h1>
          <p>Los trabajos que pueden pedir los consultorios y las categorías para clasificar el dinero.</p>
        </div>
      </div>
      <Row className="g-4">
        <Col xl={6}><TiposProtesis /></Col>
        <Col xl={6}><Categorias /></Col>
      </Row>
    </>
  );
}

function TiposProtesis() {
  const cliente = useQueryClient();
  const [nombre, setNombre] = useState('');
  const { data, error } = useQuery({ queryKey: ['tipos-protesis'], queryFn: () => api('/tipos-protesis') });
  const invalidar = () => cliente.invalidateQueries({ queryKey: ['tipos-protesis'] });
  const crear = useMutation({ mutationFn: () => api('/tipos-protesis', { metodo: 'POST', cuerpo: { nombre } }), onSuccess: () => { setNombre(''); invalidar(); } });
  const alternar = useMutation({ mutationFn: (t) => api(`/tipos-protesis/${t.id}`, { metodo: 'PATCH', cuerpo: { activo: !t.activo } }), onSuccess: invalidar });
  const [configurando, setConfigurando] = useState(null);

  return (
    <section className="panel">
      <h2>Tipos de prótesis</h2>
      <p className="texto-suave small">
        Un tipo inactivo deja de aparecer al crear pedidos; los pedidos que ya lo usan no cambian. En Configurar eliges si el
        tipo pide color y qué materiales se ofrecen.
      </p>
      <Form className="d-flex gap-2 mb-3" onSubmit={(e) => { e.preventDefault(); crear.mutate(); }}>
        <Form.Control placeholder="Nuevo tipo, por ejemplo Provisional de PMMA" aria-label="Nombre del tipo" value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} />
        <Button type="submit" disabled={nombre.trim().length < 2 || crear.isPending}>Agregar</Button>
      </Form>
      <ErrorAlerta error={error ?? crear.error ?? alternar.error} />
      <Table size="sm" className="mb-0">
        <tbody>
          {data?.tipos.map((t) => (
            <tr key={t.id}>
              <td className={t.activo ? '' : 'texto-suave'}>
                {t.nombre}
                <div className="small texto-suave">
                  {t.requiere_color ? 'Con color' : 'Sin color'} ·{' '}
                  {t.materiales.length ? t.materiales.join(', ') : 'sin materiales'}
                </div>
              </td>
              <td className="text-end text-nowrap">
                <Button size="sm" variant="link" onClick={() => setConfigurando(t)}>Configurar</Button>
                <Button size="sm" variant="link" onClick={() => alternar.mutate(t)}>{t.activo ? 'Desactivar' : 'Activar'}</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      {configurando && <ConfigurarTipo tipo={configurando} alCerrar={() => setConfigurando(null)} alGuardar={invalidar} />}
    </section>
  );
}

/** Color y materiales del tipo. Los materiales se escriben uno por renglón, en el orden en que se ofrecerán. */
function ConfigurarTipo({ tipo, alCerrar, alGuardar }) {
  const [requiereColor, setRequiereColor] = useState(tipo.requiere_color);
  const [texto, setTexto] = useState(tipo.materiales.join('\n'));
  const materiales = texto.split('\n').map((m) => m.trim()).filter(Boolean);
  const guardar = useMutation({
    mutationFn: () => api(`/tipos-protesis/${tipo.id}`, { metodo: 'PATCH', cuerpo: { requiere_color: requiereColor, materiales } }),
    onSuccess: () => {
      alGuardar();
      alCerrar();
    },
  });

  return (
    <Modal show onHide={alCerrar}>
      <Form onSubmit={(e) => { e.preventDefault(); guardar.mutate(); }}>
        <Modal.Header closeButton>
          <Modal.Title as="h2" className="h5">{tipo.nombre}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <ErrorAlerta error={guardar.error} />
          <Form.Check
            type="switch"
            id="requiere-color"
            label="Pide color (guía VITA)"
            checked={requiereColor}
            onChange={(e) => setRequiereColor(e.target.checked)}
            className="mb-3"
          />
          <Form.Label htmlFor="materiales">Materiales</Form.Label>
          <Form.Control as="textarea" id="materiales" rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} aria-describedby="ayuda-materiales" />
          <Form.Text id="ayuda-materiales">
            Uno por renglón, en el orden en que aparecerán en el pedido. Si lo dejas vacío, el pedido no pide material. Los pedidos
            ya enviados conservan el suyo.
          </Form.Text>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={alCerrar}>Cancelar</Button>
          <Button type="submit" disabled={guardar.isPending}>{guardar.isPending ? 'Guardando…' : 'Guardar'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

function Categorias() {
  const cliente = useQueryClient();
  const [nueva, setNueva] = useState({ nombre: '', tipo: 'GASTO' });
  const { data, error } = useQuery({ queryKey: ['categorias'], queryFn: () => api('/categorias-movimiento') });
  const invalidar = () => cliente.invalidateQueries({ queryKey: ['categorias'] });
  const crear = useMutation({ mutationFn: () => api('/categorias-movimiento', { metodo: 'POST', cuerpo: nueva }), onSuccess: () => { setNueva({ ...nueva, nombre: '' }); invalidar(); } });
  const alternar = useMutation({ mutationFn: (c) => api(`/categorias-movimiento/${c.id}`, { metodo: 'PATCH', cuerpo: { activo: !c.activo } }), onSuccess: invalidar });

  return (
    <section className="panel">
      <h2>Categorías de movimiento</h2>
      <p className="texto-suave small">Las marcadas como del sistema las usa la entrega de pedidos y no se modifican.</p>
      <Form className="d-flex gap-2 mb-3" onSubmit={(e) => { e.preventDefault(); crear.mutate(); }}>
        <Form.Control placeholder="Nueva categoría" aria-label="Nombre de la categoría" value={nueva.nombre} maxLength={120} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} />
        <Form.Select aria-label="Tipo" value={nueva.tipo} onChange={(e) => setNueva({ ...nueva, tipo: e.target.value })} style={{ maxWidth: '9rem' }}>
          <option value="GASTO">Gasto</option>
          <option value="INGRESO">Ingreso</option>
        </Form.Select>
        <Button type="submit" disabled={nueva.nombre.trim().length < 2 || crear.isPending}>Agregar</Button>
      </Form>
      <ErrorAlerta error={error ?? crear.error ?? alternar.error} />
      <Table size="sm" className="mb-0">
        <tbody>
          {data?.categorias.map((c) => (
            <tr key={c.id}>
              <td className={c.activo ? '' : 'texto-suave'}>{c.nombre} {c.es_sistema && <Badge bg="light" text="dark" className="border">Sistema</Badge>}</td>
              <td className="texto-suave">{TIPOS_MOV[c.tipo]}</td>
              <td className="text-end">
                {!c.es_sistema && <Button size="sm" variant="link" onClick={() => alternar.mutate(c)}>{c.activo ? 'Desactivar' : 'Activar'}</Button>}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  );
}

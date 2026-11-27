import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Col, Form, Row, Table } from 'react-bootstrap';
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

  return (
    <section className="panel">
      <h2>Tipos de prótesis</h2>
      <p className="texto-suave small">Un tipo inactivo deja de aparecer al crear pedidos; los pedidos que ya lo usan no cambian.</p>
      <Form className="d-flex gap-2 mb-3" onSubmit={(e) => { e.preventDefault(); crear.mutate(); }}>
        <Form.Control placeholder="Nuevo tipo, por ejemplo Guarda oclusal" aria-label="Nombre del tipo" value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} />
        <Button type="submit" disabled={nombre.trim().length < 2 || crear.isPending}>Agregar</Button>
      </Form>
      <ErrorAlerta error={error ?? crear.error ?? alternar.error} />
      <Table size="sm" className="mb-0">
        <tbody>
          {data?.tipos.map((t) => (
            <tr key={t.id}>
              <td className={t.activo ? '' : 'texto-suave'}>{t.nombre}</td>
              <td className="text-end">
                <Button size="sm" variant="link" onClick={() => alternar.mutate(t)}>{t.activo ? 'Desactivar' : 'Activar'}</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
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

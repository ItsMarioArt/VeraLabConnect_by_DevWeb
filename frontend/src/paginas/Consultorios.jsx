import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { z } from 'zod';
import { api } from '../api.js';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';
import { campo, errorDelServidor, mensaje, useFormulario } from '../componentes/formulario.js';

const esquema = z.object({
  nombre: z.string().trim().min(2, 'Escribe el nombre del consultorio.').max(150),
  responsable: z.string().trim().max(150),
  telefono: z.string().trim().max(30),
  email: z.union([z.literal(''), z.string().trim().email('Revisa el formato del correo.')]),
  direccion: z.string().trim().max(255),
});

export function Consultorios() {
  const cliente = useQueryClient();
  const [editar, setEditar] = useState(null); // null cerrado, {} nuevo, {...} edición
  const { data, error, isPending } = useQuery({ queryKey: ['consultorios'], queryFn: () => api('/consultorios') });
  const alternar = useMutation({
    mutationFn: (c) => api(`/consultorios/${c.id}`, { metodo: 'PATCH', cuerpo: { activo: !c.activo } }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['consultorios'] }),
  });

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Consultorios</h1>
          <p>Los consultorios que envían pedidos. Dar uno de baja cierra al instante las sesiones de sus usuarios.</p>
        </div>
        <Button onClick={() => setEditar({})}>Agregar consultorio</Button>
      </div>
      <ErrorAlerta error={error ?? alternar.error} />
      <div className="tabla-vl">
        {isPending ? (
          <div className="vacio"><Spinner size="sm" /> Cargando…</div>
        ) : !data.consultorios.length ? (
          <div className="vacio"><strong>Aún no hay consultorios</strong>Agrega el primero para poder darle usuarios.</div>
        ) : (
          <Table responsive className="mb-0">
            <thead>
              <tr><th>Nombre</th><th>Contacto</th><th className="text-end">Usuarios</th><th className="text-end">Pedidos</th><th>Estado</th><th /></tr>
            </thead>
            <tbody>
              {data.consultorios.map((c) => (
                <tr key={c.id}>
                  <td className="fw-bold">{c.nombre}</td>
                  <td>{[c.responsable, c.telefono, c.email].filter(Boolean).join(', ') || '—'}</td>
                  <td className="text-end cifra">{c._count.usuarios}</td>
                  <td className="text-end cifra">{c._count.pedidos}</td>
                  <td>{c.activo ? <Badge bg="success">Activo</Badge> : <Badge bg="secondary">De baja</Badge>}</td>
                  <td className="text-end text-nowrap">
                    <Button size="sm" variant="outline-secondary" className="me-1" onClick={() => setEditar(c)}>Editar</Button>
                    <Button size="sm" variant={c.activo ? 'outline-danger' : 'outline-success'} disabled={alternar.isPending}
                      onClick={() => (!c.activo || window.confirm(`¿Dar de baja ${c.nombre}? Sus usuarios ya no podrán entrar.`)) && alternar.mutate(c)}>
                      {c.activo ? 'Dar de baja' : 'Reactivar'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      {editar && <FormularioConsultorio consultorio={editar} alCerrar={() => setEditar(null)} />}
    </>
  );
}

function FormularioConsultorio({ consultorio, alCerrar }) {
  const cliente = useQueryClient();
  const nuevo = !consultorio.id;
  const form = useFormulario(esquema, {
    nombre: consultorio.nombre ?? '',
    responsable: consultorio.responsable ?? '',
    telefono: consultorio.telefono ?? '',
    email: consultorio.email ?? '',
    direccion: consultorio.direccion ?? '',
  });
  const guardar = useMutation({
    mutationFn: (cuerpo) => api(nuevo ? '/consultorios' : `/consultorios/${consultorio.id}`, { metodo: nuevo ? 'POST' : 'PATCH', cuerpo }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ['consultorios'] });
      alCerrar();
    },
    onError: (e) => errorDelServidor(e, form.setError),
  });
  const fila = (nombre, etiqueta, props = {}) => (
    <Form.Group className="mb-3">
      <Form.Label htmlFor={nombre}>{etiqueta}</Form.Label>
      <Form.Control {...props} {...campo(form, nombre)} />
      <Form.Control.Feedback type="invalid">{mensaje(form, nombre)}</Form.Control.Feedback>
    </Form.Group>
  );

  return (
    <Modal show onHide={alCerrar} centered>
      <Form noValidate onSubmit={form.handleSubmit((d) => guardar.mutate(d))}>
        <Modal.Header closeButton><Modal.Title as="h2">{nuevo ? 'Agregar consultorio' : `Editar ${consultorio.nombre}`}</Modal.Title></Modal.Header>
        <Modal.Body>
          {guardar.error?.codigo !== 'VALIDACION' && <ErrorAlerta error={guardar.error} />}
          {fila('nombre', 'Nombre')}
          {fila('responsable', 'Responsable')}
          {fila('telefono', 'Teléfono', { type: 'tel' })}
          {fila('email', 'Correo de contacto', { type: 'email' })}
          {fila('direccion', 'Dirección')}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={alCerrar}>Cancelar</Button>
          <Button type="submit" disabled={guardar.isPending}>{nuevo ? 'Agregar consultorio' : 'Guardar cambios'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

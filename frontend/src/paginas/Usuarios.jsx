import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Form, InputGroup, Modal, Spinner, Table } from 'react-bootstrap';
import { z } from 'zod';
import { api } from '../api.js';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';
import { campo, errorDelServidor, mensaje, useFormulario } from '../componentes/formulario.js';
import { fechaHora } from '../formato.js';
import { useSesion } from '../sesion.js';

export function Usuarios() {
  const { data: yo } = useSesion();
  const cliente = useQueryClient();
  const [editar, setEditar] = useState(null);
  const [temporal, setTemporal] = useState(null); // { usuario, contrasena }
  const { data, error, isPending } = useQuery({ queryKey: ['usuarios'], queryFn: () => api('/usuarios') });
  const invalidar = () => cliente.invalidateQueries({ queryKey: ['usuarios'] });
  const alternar = useMutation({
    mutationFn: (u) => api(`/usuarios/${u.id}`, { metodo: 'PATCH', cuerpo: { activo: !u.activo } }),
    onSuccess: invalidar,
  });
  const resetear = useMutation({
    mutationFn: (u) => api(`/usuarios/${u.id}/resetear-contrasena`, { metodo: 'POST' }),
    onSuccess: ({ contrasena_temporal }, u) => {
      invalidar();
      setTemporal({ usuario: u, contrasena: contrasena_temporal });
    },
  });

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Usuarios</h1>
          <p>Las cuentas solo las crea el laboratorio. Cada una recibe una contraseña temporal que se cambia al entrar.</p>
        </div>
        <Button onClick={() => setEditar({})}>Agregar usuario</Button>
      </div>
      <ErrorAlerta error={error ?? alternar.error ?? resetear.error} />
      <div className="tabla-vl">
        {isPending ? (
          <div className="vacio"><Spinner size="sm" /> Cargando…</div>
        ) : (
          <Table responsive className="mb-0">
            <thead>
              <tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Último acceso</th><th>Estado</th><th /></tr>
            </thead>
            <tbody>
              {data.usuarios.map((u) => (
                <tr key={u.id}>
                  <td className="fw-bold">{u.nombre}</td>
                  <td>{u.email}</td>
                  <td>{u.rol === 'ADMIN' ? 'Laboratorio' : u.consultorio?.nombre}</td>
                  <td>{fechaHora(u.ultimo_acceso)}</td>
                  <td className="text-nowrap">
                    {!u.activo ? <Badge bg="secondary">De baja</Badge> : u.bloqueado ? <Badge bg="warning" text="dark">Bloqueado 15 min</Badge> : <Badge bg="success">Activo</Badge>}
                    {u.activo && u.debe_cambiar_contrasena && <div className="small texto-suave">Falta crear su contraseña</div>}
                  </td>
                  <td className="text-end text-nowrap">
                    <Button size="sm" variant="outline-secondary" className="me-1" onClick={() => setEditar(u)}>Editar</Button>
                    <Button size="sm" variant="outline-secondary" className="me-1" disabled={resetear.isPending}
                      onClick={() => window.confirm(`¿Restablecer la contraseña de ${u.nombre}? Se cerrarán sus sesiones.`) && resetear.mutate(u)}>
                      Restablecer contraseña
                    </Button>
                    {u.id !== yo.id && (
                      <Button size="sm" variant={u.activo ? 'outline-danger' : 'outline-success'} disabled={alternar.isPending}
                        onClick={() => (!u.activo || window.confirm(`¿Dar de baja a ${u.nombre}?`)) && alternar.mutate(u)}>
                        {u.activo ? 'Dar de baja' : 'Reactivar'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      {editar && (
        <FormularioUsuario
          usuario={editar}
          alCerrar={() => setEditar(null)}
          alCrear={(usuario, contrasena) => setTemporal({ usuario, contrasena })}
        />
      )}
      {temporal && <ContrasenaTemporal {...temporal} alCerrar={() => setTemporal(null)} />}
    </>
  );
}

const esquemaUsuario = (nuevo) =>
  z
    .object({
      nombre: z.string().trim().min(2, 'Escribe el nombre.').max(150),
      email: z.string().trim().email('Revisa el formato del correo.'),
      rol: nuevo ? z.enum(['ADMIN', 'CONSULTORIO']) : z.any(),
      consultorio_id: z.string(),
    })
    .refine((d) => d.rol === 'ADMIN' || d.consultorio_id, { message: 'Elige el consultorio.', path: ['consultorio_id'] });

function FormularioUsuario({ usuario, alCerrar, alCrear }) {
  const cliente = useQueryClient();
  const nuevo = !usuario.id;
  const form = useFormulario(esquemaUsuario(nuevo), {
    nombre: usuario.nombre ?? '',
    email: usuario.email ?? '',
    rol: usuario.rol ?? 'CONSULTORIO',
    consultorio_id: usuario.consultorio_id ? String(usuario.consultorio_id) : '',
  });
  const rol = form.watch('rol');
  const consultorios = useQuery({ queryKey: ['consultorios', 'activos'], queryFn: () => api('/consultorios', { consulta: { activo: 'true' } }) });
  const guardar = useMutation({
    mutationFn: (d) => {
      const consultorio_id = d.rol === 'ADMIN' ? null : Number(d.consultorio_id);
      return nuevo
        ? api('/usuarios', { metodo: 'POST', cuerpo: { nombre: d.nombre, email: d.email, rol: d.rol, consultorio_id } })
        : api(`/usuarios/${usuario.id}`, {
            metodo: 'PATCH',
            cuerpo: { nombre: d.nombre, email: d.email, ...(usuario.rol === 'CONSULTORIO' ? { consultorio_id } : {}) },
          });
    },
    onSuccess: (r) => {
      cliente.invalidateQueries({ queryKey: ['usuarios'] });
      alCerrar();
      if (nuevo) alCrear(r.usuario, r.contrasena_temporal);
    },
    onError: (e) => errorDelServidor(e, form.setError),
  });
  const esConsultorio = (nuevo ? rol : usuario.rol) === 'CONSULTORIO';

  return (
    <Modal show onHide={alCerrar} centered>
      <Form noValidate onSubmit={form.handleSubmit((d) => guardar.mutate(d))}>
        <Modal.Header closeButton><Modal.Title as="h2">{nuevo ? 'Agregar usuario' : `Editar a ${usuario.nombre}`}</Modal.Title></Modal.Header>
        <Modal.Body>
          {guardar.error?.codigo !== 'VALIDACION' && <ErrorAlerta error={guardar.error} />}
          <Form.Group className="mb-3">
            <Form.Label htmlFor="nombre">Nombre</Form.Label>
            <Form.Control {...campo(form, 'nombre')} />
            <Form.Control.Feedback type="invalid">{mensaje(form, 'nombre')}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Label htmlFor="email">Correo</Form.Label>
            <Form.Control type="email" {...campo(form, 'email')} />
            <Form.Control.Feedback type="invalid">{mensaje(form, 'email')}</Form.Control.Feedback>
          </Form.Group>
          {nuevo && (
            <Form.Group className="mb-3">
              <Form.Label as="legend" className="fs-6">Tipo de cuenta</Form.Label>
              <Form.Check type="radio" id="rol-consultorio" label="Consultorio: crea y sigue sus propios pedidos" value="CONSULTORIO" {...form.register('rol')} />
              <Form.Check type="radio" id="rol-admin" label="Laboratorio: administra todo, incluidas las finanzas" value="ADMIN" {...form.register('rol')} />
            </Form.Group>
          )}
          {esConsultorio && (
            <Form.Group className="mb-3">
              <Form.Label htmlFor="consultorio_id">Consultorio</Form.Label>
              <Form.Select {...campo(form, 'consultorio_id')}>
                <option value="">Elige un consultorio</option>
                {consultorios.data?.consultorios.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </Form.Select>
              <Form.Control.Feedback type="invalid">{mensaje(form, 'consultorio_id')}</Form.Control.Feedback>
            </Form.Group>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={alCerrar}>Cancelar</Button>
          <Button type="submit" disabled={guardar.isPending}>{nuevo ? 'Agregar usuario' : 'Guardar cambios'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

function ContrasenaTemporal({ usuario, contrasena, alCerrar }) {
  const [copiada, setCopiada] = useState(false);
  return (
    <Modal show onHide={alCerrar} centered backdrop="static">
      <Modal.Header><Modal.Title as="h2">Contraseña temporal de {usuario.nombre}</Modal.Title></Modal.Header>
      <Modal.Body>
        <p>Compártela con {usuario.email} por un medio privado. Solo se muestra esta vez; al entrar, el sistema le pedirá crear la suya.</p>
        <InputGroup>
          <Form.Control readOnly value={contrasena} aria-label="Contraseña temporal" className="cifra fs-5" onFocus={(e) => e.target.select()} />
          <Button variant="outline-secondary" onClick={() => navigator.clipboard.writeText(contrasena).then(() => setCopiada(true))}>
            {copiada ? 'Copiada' : 'Copiar'}
          </Button>
        </InputGroup>
      </Modal.Body>
      <Modal.Footer><Button onClick={alCerrar}>Listo</Button></Modal.Footer>
    </Modal>
  );
}

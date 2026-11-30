import { useQuery } from '@tanstack/react-query';
import { Button, Col, Form, Row } from 'react-bootstrap';
import { z } from 'zod';
import { api } from '../api.js';
import { esAdmin, useSesion } from '../sesion.js';
import { ErrorAlerta } from './ErrorAlerta.jsx';
import { campo, mensaje, useFormulario } from './formulario.js';

const opcional = (max) => z.string().trim().max(max, `Máximo ${max} caracteres.`);
const esquema = (pideConsultorio) =>
  z.object({
    consultorio_id: pideConsultorio ? z.coerce.number().int().positive('Elige el consultorio.') : z.any().optional(),
    tipo_protesis_id: z.coerce.number().int().positive('Elige el tipo de trabajo.'),
    paciente: z.string().trim().min(2, 'Escribe el nombre o la referencia del paciente.').max(150),
    piezas: opcional(100),
    color: opcional(50),
    material: opcional(100),
    fecha_entrega_solicitada: z.string(),
    indicaciones: opcional(5000),
  });

const VACIO = { consultorio_id: '', tipo_protesis_id: '', paciente: '', piezas: '', color: '', material: '', fecha_entrega_solicitada: '', indicaciones: '' };

/** Formulario de alta y de edición. `alGuardar(cuerpo, setError)` recibe el cuerpo listo para la API. */
export function FormularioPedido({ inicial, edicion = false, alGuardar, guardando, textoGuardando = 'Guardando…', error, alCancelar, extra }) {
  const { data: usuario } = useSesion();
  const pideConsultorio = esAdmin(usuario) && !edicion;
  const form = useFormulario(esquema(pideConsultorio), { ...VACIO, ...inicial });
  const tipos = useQuery({ queryKey: ['tipos-protesis'], queryFn: () => api('/tipos-protesis') });
  const consultorios = useQuery({
    queryKey: ['consultorios', 'activos'],
    queryFn: () => api('/consultorios', { consulta: { activo: 'true' } }),
    enabled: pideConsultorio,
  });

  const enviar = form.handleSubmit((d) => {
    const cuerpo = { ...d, fecha_entrega_solicitada: d.fecha_entrega_solicitada || null };
    if (!pideConsultorio) delete cuerpo.consultorio_id;
    alGuardar(cuerpo, form.setError);
  });

  const texto = (nombre, etiqueta, props = {}) => (
    <>
      <Form.Label htmlFor={nombre}>{etiqueta}</Form.Label>
      <Form.Control {...props} {...campo(form, nombre)} />
      <Form.Control.Feedback type="invalid">{mensaje(form, nombre)}</Form.Control.Feedback>
    </>
  );

  return (
    <Form noValidate onSubmit={enviar} className="panel">
      {error && error.codigo !== 'VALIDACION' && <ErrorAlerta error={error} />}
      <Row className="g-3">
        {pideConsultorio && (
          <Col md={6}>
            <Form.Label htmlFor="consultorio_id">Consultorio</Form.Label>
            <Form.Select {...campo(form, 'consultorio_id')}>
              <option value="">Elige un consultorio</option>
              {consultorios.data?.consultorios.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </Form.Select>
            <Form.Control.Feedback type="invalid">{mensaje(form, 'consultorio_id')}</Form.Control.Feedback>
          </Col>
        )}
        <Col md={6}>
          <Form.Label htmlFor="tipo_protesis_id">Tipo de trabajo</Form.Label>
          <Form.Select {...campo(form, 'tipo_protesis_id')}>
            <option value="">Elige el tipo de prótesis</option>
            {tipos.data?.tipos
              .filter((t) => t.activo || String(t.id) === String(inicial?.tipo_protesis_id))
              .map((t) => (
                <option key={t.id} value={t.id}>{t.nombre}</option>
              ))}
          </Form.Select>
          <Form.Control.Feedback type="invalid">{mensaje(form, 'tipo_protesis_id')}</Form.Control.Feedback>
        </Col>
        <Col md={6}>
          {texto('paciente', 'Paciente', { 'aria-describedby': 'ayuda-paciente' })}
          <Form.Text id="ayuda-paciente">Nombre o la referencia que use tu consultorio.</Form.Text>
        </Col>
        <Col md={4}>{texto('piezas', 'Piezas', { placeholder: 'Ej. 11, 21' })}</Col>
        <Col md={4}>{texto('color', 'Color', { placeholder: 'Ej. A2' })}</Col>
        <Col md={4}>{texto('material', 'Material')}</Col>
        <Col md={4}>{texto('fecha_entrega_solicitada', 'Entrega solicitada', { type: 'date' })}</Col>
        <Col xs={12}>{texto('indicaciones', 'Indicaciones', { as: 'textarea', rows: 4 })}</Col>
      </Row>
      {extra}
      <div className="d-flex gap-2 mt-4">
        <Button type="submit" disabled={guardando}>{guardando ? textoGuardando : edicion ? 'Guardar cambios' : 'Enviar pedido'}</Button>
        {alCancelar && <Button variant="outline-secondary" onClick={alCancelar}>Cancelar</Button>}
      </div>
    </Form>
  );
}

import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { Button, Col, Form, Row } from 'react-bootstrap';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../api.js';
import { esAdmin, useSesion } from '../sesion.js';
import { CalendarioEntrega } from './CalendarioEntrega.jsx';
import { ErrorAlerta } from './ErrorAlerta.jsx';
import { campo, mensaje, useFormulario } from './formulario.js';
import { SelectorDientes } from './SelectorDientes.jsx';

// Guía VITA clásica completa; la misma lista valida el servidor (backend/src/pedidos/esquemas.js).
export const COLORES = ['A1', 'A2', 'A3', 'A3.5', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D2', 'D3', 'D4'];

// Qué abarca el trabajo: dientes elegidos en el odontograma o una prótesis total por arcada.
export const ALCANCES = [
  ['', 'Dientes específicos'],
  ['SUPERIOR', 'Prótesis total superior'],
  ['INFERIOR', 'Prótesis total inferior'],
  ['AMBAS', 'Prótesis total superior e inferior'],
];
export const textoPiezas = (p) =>
  p.arcada_total ? ALCANCES.find(([v]) => v === p.arcada_total)[1] : p.piezas.length ? p.piezas.join(', ') : '—';

const opcional = (max) => z.string().trim().max(max, `Máximo ${max} caracteres.`);
const esquemaBase = (pideConsultorio) =>
  z.object({
    consultorio_id: pideConsultorio ? z.coerce.number().int().positive('Elige el consultorio.') : z.any().optional(),
    tipo_protesis_id: z.coerce.number().int().positive('Elige el tipo de trabajo.'),
    paciente: z.string().trim().min(2, 'Escribe el nombre o la referencia del paciente.').max(150),
    piezas: z.array(z.number()),
    arcada_total: z.string(),
    color: z.string(),
    material: z.string(),
    fecha_entrega_solicitada: z.string().min(1, 'Elige la fecha de entrega.'),
    indicaciones: opcional(5000),
  });

const VACIO = { consultorio_id: '', tipo_protesis_id: '', paciente: '', piezas: [], arcada_total: '', color: '', material: '', fecha_entrega_solicitada: '', indicaciones: '' };

/**
 * Formulario de alta y de edición. `alGuardar(cuerpo, setError)` recibe el cuerpo listo para la API.
 * Color y material dependen del tipo de trabajo: solo aparecen si el tipo los usa.
 */
export function FormularioPedido({ inicial, edicion = false, pedidoId, alGuardar, guardando, textoGuardando = 'Guardando…', error, alCancelar, extra }) {
  const { data: usuario } = useSesion();
  const pideConsultorio = esAdmin(usuario) && !edicion;
  const tipos = useQuery({ queryKey: ['tipos-protesis'], queryFn: () => api('/tipos-protesis') });
  const consultorios = useQuery({
    queryKey: ['consultorios', 'activos'],
    queryFn: () => api('/consultorios', { consulta: { activo: 'true' } }),
    enabled: pideConsultorio,
  });

  // El esquema lee los tipos desde una referencia: así se arma una sola vez y siempre ve la lista actual.
  const listaTipos = useRef([]);
  listaTipos.current = tipos.data?.tipos ?? [];
  const tipoDe = (id) => listaTipos.current.find((t) => String(t.id) === String(id));
  const esquema = useMemo(
    () =>
      esquemaBase(pideConsultorio).superRefine((d, ctx) => {
        const t = tipoDe(d.tipo_protesis_id);
        if (!d.arcada_total && !d.piezas.length) ctx.addIssue({ code: 'custom', path: ['piezas'], message: 'Elige los dientes del trabajo o marca prótesis total.' });
        if (t?.requiere_color && !d.color) ctx.addIssue({ code: 'custom', path: ['color'], message: 'Elige el color.' });
        if (t?.materiales.length && !d.material) ctx.addIssue({ code: 'custom', path: ['material'], message: 'Elige el material.' });
      }),
    [pideConsultorio],
  );
  const form = useFormulario(esquema, { ...VACIO, ...inicial });

  const tipo = tipoDe(form.watch('tipo_protesis_id'));
  const materiales = tipo?.materiales ?? [];
  // Al cambiar de tipo se descartan el color o el material que el nuevo tipo no usa.
  useEffect(() => {
    if (!tipo) return;
    if (!tipo.requiere_color && form.getValues('color')) form.setValue('color', '');
    if (!tipo.materiales.includes(form.getValues('material'))) form.setValue('material', '');
  }, [tipo, form]);

  const enviar = form.handleSubmit((d) => {
    // Una prótesis total no lleva dientes; se manda la arcada (o null) para que el cambio quede explícito.
    const total = d.arcada_total || null;
    const cuerpo = { ...d, arcada_total: total, piezas: total ? [] : d.piezas, color: d.color || null, material: d.material || null };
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
  const errorDe = (nombre) => mensaje(form, nombre) && <div className="invalid-feedback d-block">{mensaje(form, nombre)}</div>;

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

        <Col xs={12}>
          <fieldset>
            <legend className="form-label fs-6 mb-2">Piezas</legend>
            <div className="d-flex flex-wrap gap-3 mb-2">
              {ALCANCES.map(([valor, texto]) => (
                <Form.Check
                  key={valor || 'dientes'}
                  type="radio"
                  id={`alcance-${valor || 'dientes'}`}
                  label={texto}
                  value={valor}
                  {...form.register('arcada_total', { onChange: () => form.clearErrors('piezas') })}
                />
              ))}
            </div>
            {form.watch('arcada_total') ? (
              <p className="texto-suave small mb-0">Una prótesis total no lleva dientes específicos.</p>
            ) : (
              <>
                <span id="piezas-etiqueta" className="visually-hidden">Dientes</span>
                <Controller
                  control={form.control}
                  name="piezas"
                  render={({ field }) => (
                    <SelectorDientes id="piezas" valor={field.value} alCambiar={field.onChange} describedBy="ayuda-piezas" invalido={Boolean(mensaje(form, 'piezas'))} />
                  )}
                />
                <Form.Text id="ayuda-piezas">
                  Toca los dientes del trabajo (numeración FDI).{' '}
                  {form.watch('piezas').length ? `Elegidos: ${form.watch('piezas').join(', ')}.` : 'Ninguno elegido.'}
                </Form.Text>
              </>
            )}
            {errorDe('piezas')}
          </fieldset>
        </Col>

        {tipo?.requiere_color && (
          <Col md={4}>
            <Form.Label htmlFor="color">Color</Form.Label>
            <Form.Select {...campo(form, 'color')}>
              <option value="">Elige el color</option>
              {COLORES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Form.Select>
            <Form.Control.Feedback type="invalid">{mensaje(form, 'color')}</Form.Control.Feedback>
          </Col>
        )}
        {materiales.length > 0 && (
          <Col md={tipo?.requiere_color ? 8 : 6}>
            <Form.Label htmlFor="material">Material</Form.Label>
            <Form.Select {...campo(form, 'material')}>
              <option value="">Elige el material</option>
              {materiales.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Form.Select>
            <Form.Control.Feedback type="invalid">{mensaje(form, 'material')}</Form.Control.Feedback>
          </Col>
        )}

        <Col md={6} lg={5}>
          <Form.Label as="div" id="fecha_entrega_solicitada-etiqueta">Entrega solicitada</Form.Label>
          <Controller
            control={form.control}
            name="fecha_entrega_solicitada"
            render={({ field }) => (
              <CalendarioEntrega
                id="fecha_entrega_solicitada"
                valor={field.value}
                alCambiar={field.onChange}
                pedidoId={pedidoId}
                describedBy="ayuda-fecha"
                invalido={Boolean(mensaje(form, 'fecha_entrega_solicitada'))}
              />
            )}
          />
          {errorDe('fecha_entrega_solicitada')}
          <Form.Text id="ayuda-fecha">
            De lunes a viernes sin feriados oficiales, a partir del cuarto día hábil después del pedido. Los días sin cupo
            aparecen tachados y los feriados, en rojo.
          </Form.Text>
        </Col>
        <Col md={6} lg={7}>{texto('indicaciones', 'Indicaciones', { as: 'textarea', rows: 6 })}</Col>
      </Row>
      {extra}
      <div className="d-flex gap-2 mt-4">
        <Button type="submit" disabled={guardando}>{guardando ? textoGuardando : edicion ? 'Guardar cambios' : 'Enviar pedido'}</Button>
        {alCancelar && <Button variant="outline-secondary" onClick={alCancelar}>Cancelar</Button>}
      </div>
    </Form>
  );
}

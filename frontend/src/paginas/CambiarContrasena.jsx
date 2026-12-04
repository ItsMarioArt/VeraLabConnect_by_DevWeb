import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Form } from 'react-bootstrap';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { api } from '../api.js';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';
import { campo, errorDelServidor, mensaje, useFormulario } from '../componentes/formulario.js';
import { useSesion } from '../sesion.js';

const esquema = z
  .object({
    actual: z.string().min(1, 'Escribe tu contraseña actual.'),
    nueva: z.string().min(10, 'Usa al menos 10 caracteres.').max(128, 'Usa como máximo 128 caracteres.'),
    confirmacion: z.string(),
  })
  .refine((d) => d.nueva === d.confirmacion, { message: 'Las contraseñas no coinciden.', path: ['confirmacion'] });

export function CambiarContrasena() {
  const { data: usuario } = useSesion();
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const form = useFormulario(esquema, { actual: '', nueva: '', confirmacion: '' });
  const cambiar = useMutation({
    mutationFn: ({ actual, nueva }) => api('/auth/cambiar-contrasena', { metodo: 'POST', cuerpo: { actual, nueva } }),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ['sesion'] });
      navegar('/pedidos', { replace: true });
    },
    onError: (e) => errorDelServidor(e, form.setError),
  });
  const temporal = usuario.debe_cambiar_contrasena;

  return (
    <div className="d-flex justify-content-center p-4">
      <div className="panel" style={{ maxWidth: '30rem', width: '100%' }}>
        <h1 className="mb-2">{temporal ? 'Crea tu contraseña' : 'Cambiar contraseña'}</h1>
        <p className="texto-suave">
          {temporal
            ? 'Entraste con una contraseña temporal. Para continuar, elige una propia que solo tú conozcas.'
            : 'Al cambiarla se cerrará tu sesión en los demás equipos.'}
        </p>
        <Form noValidate onSubmit={form.handleSubmit((d) => cambiar.mutate(d))}>
          {cambiar.error?.codigo !== 'VALIDACION' && <ErrorAlerta error={cambiar.error} />}
          <Form.Group className="mb-3">
            <Form.Label htmlFor="actual">{temporal ? 'Contraseña temporal' : 'Contraseña actual'}</Form.Label>
            <Form.Control type="password" autoComplete="current-password" {...campo(form, 'actual')} />
            <Form.Control.Feedback type="invalid">{mensaje(form, 'actual')}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Label htmlFor="nueva">Nueva contraseña</Form.Label>
            <Form.Control type="password" autoComplete="new-password" aria-describedby="ayuda-nueva" {...campo(form, 'nueva')} />
            <Form.Text id="ayuda-nueva">Al menos 10 caracteres. Una frase corta es fácil de recordar y difícil de adivinar.</Form.Text>
            <Form.Control.Feedback type="invalid">{mensaje(form, 'nueva')}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-4">
            <Form.Label htmlFor="confirmacion">Repite la nueva contraseña</Form.Label>
            <Form.Control type="password" autoComplete="new-password" {...campo(form, 'confirmacion')} />
            <Form.Control.Feedback type="invalid">{mensaje(form, 'confirmacion')}</Form.Control.Feedback>
          </Form.Group>
          <div className="d-flex gap-2">
            <Button type="submit" disabled={cambiar.isPending}>{cambiar.isPending ? 'Guardando…' : 'Guardar contraseña'}</Button>
            {!temporal && <Button variant="outline-secondary" onClick={() => navegar(-1)}>Cancelar</Button>}
          </div>
        </Form>
      </div>
    </div>
  );
}

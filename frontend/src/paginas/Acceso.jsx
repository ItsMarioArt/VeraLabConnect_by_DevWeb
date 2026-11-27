import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Form } from 'react-bootstrap';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { api } from '../api.js';
import { Diente } from '../componentes/Diente.jsx';
import { ErrorAlerta } from '../componentes/ErrorAlerta.jsx';
import { campo, mensaje, useFormulario } from '../componentes/formulario.js';
import { useSesion } from '../sesion.js';

const esquema = z.object({
  email: z.string().trim().min(1, 'Escribe tu correo.').email('Revisa el formato del correo.'),
  contrasena: z.string().min(1, 'Escribe tu contraseña.'),
});

export function Acceso() {
  const { data: usuario } = useSesion();
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const desde = useLocation().state?.desde ?? '/pedidos';
  const form = useFormulario(esquema, { email: '', contrasena: '' });
  const entrar = useMutation({
    mutationFn: (datos) => api('/auth/login', { metodo: 'POST', cuerpo: datos }),
    onSuccess: ({ usuario }) => {
      cliente.setQueryData(['sesion'], usuario);
      navegar(usuario.debe_cambiar_contrasena ? '/cambiar-contrasena' : desde, { replace: true });
    },
  });

  if (usuario) return <Navigate to={usuario.debe_cambiar_contrasena ? '/cambiar-contrasena' : '/pedidos'} replace />;

  return (
    <div className="acceso">
      <section className="lado">
        <div className="marca"><Diente /> VeraLab Connect</div>
        <div>
          <h1>Pedidos y seguimiento del laboratorio dental</h1>
          <p>Envía un pedido con sus archivos y consulta en qué etapa va, desde el diseño hasta la entrega.</p>
        </div>
        <p className="small mb-0">Las cuentas las crea el laboratorio. Si no tienes una, pídela a VeraLab.</p>
      </section>
      <section className="formulario">
        <h2 className="h1 mb-4">Iniciar sesión</h2>
        <Form noValidate onSubmit={form.handleSubmit((d) => entrar.mutate(d))}>
          <ErrorAlerta error={entrar.error} />
          <Form.Group className="mb-3">
            <Form.Label htmlFor="email">Correo</Form.Label>
            <Form.Control type="email" autoComplete="username" autoFocus {...campo(form, 'email')} />
            <Form.Control.Feedback type="invalid">{mensaje(form, 'email')}</Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-4">
            <Form.Label htmlFor="contrasena">Contraseña</Form.Label>
            <Form.Control type="password" autoComplete="current-password" {...campo(form, 'contrasena')} />
            <Form.Control.Feedback type="invalid">{mensaje(form, 'contrasena')}</Form.Control.Feedback>
          </Form.Group>
          <Button type="submit" className="w-100" disabled={entrar.isPending}>
            {entrar.isPending ? 'Entrando…' : 'Entrar'}
          </Button>
          <p className="small texto-suave mt-3 mb-0">
            Por seguridad, después de 3 intentos fallidos la cuenta se bloquea 15 minutos.
            Si olvidaste tu contraseña, pide al laboratorio que la restablezca.
          </p>
        </Form>
      </section>
    </div>
  );
}

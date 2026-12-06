import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'react-bootstrap';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { api } from '../api.js';
import { esAdmin, useSesion } from '../sesion.js';
import { Avisos } from './Avisos.jsx';
import { Diente } from './Diente.jsx';

export function Marco() {
  const { data: usuario } = useSesion();
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const salir = useMutation({
    mutationFn: () => api('/auth/logout', { metodo: 'POST' }),
    onSettled: () => {
      cliente.clear();
      navegar('/acceso', { replace: true });
    },
  });

  return (
    <div className="marco">
      <aside className="lateral">
        <div className="d-flex align-items-center justify-content-between gap-2">
          <NavLink to="/pedidos" className="marca"><Diente /> VeraLab Connect</NavLink>
          <Avisos />
        </div>
        <nav aria-label="Principal">
          <NavLink to="/pedidos" end>Pedidos</NavLink>
          <NavLink to="/pedidos/nuevo">Nuevo pedido</NavLink>
          {esAdmin(usuario) && (
            <>
              <span className="grupo">Finanzas</span>
              <NavLink to="/dashboard">Resumen</NavLink>
              <NavLink to="/movimientos">Movimientos</NavLink>
              <span className="grupo">Administración</span>
              <NavLink to="/consultorios">Consultorios</NavLink>
              <NavLink to="/usuarios">Usuarios</NavLink>
              <NavLink to="/catalogos">Catálogos</NavLink>
            </>
          )}
        </nav>
        <div className="pie">
          <div className="fw-bold text-white">{usuario.nombre}</div>
          <div>{usuario.consultorio?.nombre ?? 'Laboratorio'}</div>
          <NavLink to="/cambiar-contrasena" className="d-block mt-2 text-reset small">Cambiar contraseña</NavLink>
          <Button variant="link" size="sm" className="mt-1" onClick={() => salir.mutate()} disabled={salir.isPending}>
            Cerrar sesión
          </Button>
        </div>
      </aside>
      <main className="contenido" id="contenido">
        <Outlet />
      </main>
    </div>
  );
}

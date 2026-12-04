import { Spinner } from 'react-bootstrap';
import { Navigate, useLocation } from 'react-router';
import { useSesion } from '../sesion.js';
import { ErrorAlerta } from './ErrorAlerta.jsx';

/**
 * Decide si se muestra una pantalla. Es solo comodidad para el usuario:
 * quien autoriza de verdad es el servidor en cada petición.
 */
export function Guarda({ children, rol, permitirCambioPendiente = false }) {
  const { data: usuario, isPending, error } = useSesion();
  const ubicacion = useLocation();
  if (isPending) {
    return (
      <div className="d-flex justify-content-center p-5">
        <Spinner animation="border" role="status"><span className="visually-hidden">Cargando</span></Spinner>
      </div>
    );
  }
  if (error) return <div className="p-4"><ErrorAlerta error={error} /></div>;
  if (!usuario) return <Navigate to="/acceso" replace state={{ desde: ubicacion.pathname }} />;
  if (usuario.debe_cambiar_contrasena && !permitirCambioPendiente) return <Navigate to="/cambiar-contrasena" replace />;
  if (rol && usuario.rol !== rol) return <Navigate to="/pedidos" replace />;
  return children;
}

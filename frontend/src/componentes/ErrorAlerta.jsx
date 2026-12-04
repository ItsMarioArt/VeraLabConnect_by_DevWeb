import { Alert } from 'react-bootstrap';

export function ErrorAlerta({ error, className = '' }) {
  if (!error) return null;
  const mensaje = error.codigo === 'RED' ? 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.' : error.message;
  return <Alert variant="danger" className={className} role="alert">{mensaje}</Alert>;
}

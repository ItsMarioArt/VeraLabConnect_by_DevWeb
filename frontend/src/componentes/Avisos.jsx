import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Dropdown } from 'react-bootstrap';
import { useNavigate } from 'react-router';
import { api, POLLING_MS } from '../api.js';
import { fechaHora } from '../formato.js';

const Campana = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M12 3a6 6 0 0 0-6 6v3.6L4.3 16a1 1 0 0 0 .9 1.5h13.6a1 1 0 0 0 .9-1.5L18 12.6V9a6 6 0 0 0-6-6Zm-2 16a2 2 0 0 0 4 0Z" fill="currentColor" />
  </svg>
);

export function Avisos() {
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const { data } = useQuery({ queryKey: ['notificaciones'], queryFn: () => api('/notificaciones'), refetchInterval: POLLING_MS });
  const leer = useMutation({
    mutationFn: (id) => api(id ? `/notificaciones/${id}/leer` : '/notificaciones/leer-todas', { metodo: 'POST' }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['notificaciones'] }),
  });
  const sinLeer = data?.no_leidas ?? 0;

  return (
    <Dropdown align="end">
      <Dropdown.Toggle as={Button} variant="link" className="campana text-white p-1" aria-label={sinLeer ? `Avisos: ${sinLeer} sin leer` : 'Avisos'}>
        <Campana />
        {sinLeer > 0 && <span className="punto">{sinLeer > 9 ? '9+' : sinLeer}</span>}
      </Dropdown.Toggle>
      <Dropdown.Menu style={{ width: '22rem' }} className="p-0">
        <div className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
          <strong>Avisos</strong>
          {sinLeer > 0 && <Button variant="link" size="sm" className="p-0" onClick={() => leer.mutate()}>Marcar todos como leídos</Button>}
        </div>
        <div className="lista-avisos">
          {!data?.notificaciones.length && <p className="px-3 py-3 m-0 texto-suave">Aquí verás los cambios de tus pedidos.</p>}
          {data?.notificaciones.map((n) => (
            <Dropdown.Item
              as="button"
              key={n.id}
              className={`aviso text-wrap ${n.leida_en ? '' : 'nueva'}`}
              onClick={() => {
                if (!n.leida_en) leer.mutate(n.id);
                if (n.pedido_id) navegar(`/pedidos/${n.pedido_id}`);
              }}
            >
              <div>{n.mensaje}</div>
              <small className="texto-suave">{fechaHora(n.creado_en)}</small>
            </Dropdown.Item>
          ))}
        </div>
      </Dropdown.Menu>
    </Dropdown>
  );
}

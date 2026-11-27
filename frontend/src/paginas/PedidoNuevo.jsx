import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from '../api.js';
import { errorDelServidor } from '../componentes/formulario.js';
import { FormularioPedido } from '../componentes/FormularioPedido.jsx';

export function PedidoNuevo() {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const crear = useMutation({ mutationFn: (cuerpo) => api('/pedidos', { metodo: 'POST', cuerpo }) });

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Nuevo pedido</h1>
          <p>Después de enviarlo podrás adjuntar escaneos, fotos o la orden en PDF.</p>
        </div>
      </div>
      <FormularioPedido
        guardando={crear.isPending}
        error={crear.error}
        alCancelar={() => navegar('/pedidos')}
        alGuardar={(cuerpo, setError) =>
          crear.mutate(cuerpo, {
            onSuccess: ({ pedido }) => {
              cliente.invalidateQueries({ queryKey: ['pedidos'] });
              navegar(`/pedidos/${pedido.id}`, { state: { aviso: `Pedido ${pedido.folio} enviado.` } });
            },
            onError: (e) => errorDelServidor(e, setError),
          })
        }
      />
    </>
  );
}

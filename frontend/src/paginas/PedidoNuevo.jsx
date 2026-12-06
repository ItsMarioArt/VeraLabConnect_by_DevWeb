import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api.js';
import { errorDelServidor } from '../componentes/formulario.js';
import { FormularioPedido } from '../componentes/FormularioPedido.jsx';
import { SeleccionArchivos } from '../componentes/SeleccionArchivos.jsx';
import { subir } from '../componentes/subida.js';

export function PedidoNuevo() {
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const [seleccion, setSeleccion] = useState([]);
  const [progreso, setProgreso] = useState(null);
  const crear = useMutation({ mutationFn: (cuerpo) => api('/pedidos', { metodo: 'POST', cuerpo }) });

  // Los archivos necesitan el pedido ya creado. Si alguno falla, el pedido queda enviado
  // y el detalle dice cuáles volver a adjuntar.
  async function subirSeleccion(pedido) {
    const fallidos = [];
    for (const [i, e] of seleccion.entries()) {
      const base = { clave: e.clave, n: i + 1, total: seleccion.length };
      setProgreso({ ...base, pct: 0 });
      try {
        await subir(pedido.id, e.archivo, e.comentario, (pct) => setProgreso({ ...base, pct }));
      } catch (err) {
        fallidos.push({ nombre: e.archivo.name, mensaje: err.message });
      }
    }
    navegar(`/pedidos/${pedido.id}`, {
      state: { aviso: `Pedido ${pedido.folio} enviado.`, subidos: seleccion.length - fallidos.length, fallidos },
    });
  }

  const ocupado = crear.isPending || progreso !== null;

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Nuevo pedido</h1>
          <p>Describe el trabajo y adjunta las fotos, el video o los escaneos que ayuden al laboratorio.</p>
        </div>
      </div>
      <FormularioPedido
        guardando={ocupado}
        textoGuardando={progreso ? `Subiendo archivo ${progreso.n} de ${progreso.total}…` : 'Enviando…'}
        error={crear.error}
        alCancelar={() => navegar('/pedidos')}
        alGuardar={(cuerpo, setError) =>
          crear.mutate(cuerpo, {
            onSuccess: ({ pedido }) => {
              cliente.invalidateQueries({ queryKey: ['pedidos'] });
              subirSeleccion(pedido);
            },
            onError: (e) => errorDelServidor(e, setError),
          })
        }
        extra={
          <fieldset className="archivos-referencia">
            <legend>Archivos de referencia</legend>
            <p className="texto-suave">
              Opcional. En cada archivo puedes escribir qué debe revisar el laboratorio. También podrás adjuntar más después.
            </p>
            <SeleccionArchivos id="archivos-nuevo" etiqueta="Elegir archivos" seleccion={seleccion} alCambiar={setSeleccion} deshabilitado={ocupado} progreso={progreso} />
          </fieldset>
        }
      />
    </>
  );
}

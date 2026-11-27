import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { Guarda } from './componentes/Guarda.jsx';
import { Marco } from './componentes/Marco.jsx';
import { Acceso } from './paginas/Acceso.jsx';
import { CambiarContrasena } from './paginas/CambiarContrasena.jsx';
import { Catalogos } from './paginas/Catalogos.jsx';
import { Consultorios } from './paginas/Consultorios.jsx';
import { Movimientos } from './paginas/Movimientos.jsx';
import { PedidoDetalle } from './paginas/PedidoDetalle.jsx';
import { PedidoNuevo } from './paginas/PedidoNuevo.jsx';
import { Pedidos } from './paginas/Pedidos.jsx';
import { Usuarios } from './paginas/Usuarios.jsx';

// Recharts es pesado y solo lo usa el ADMIN: se descarga al abrir el resumen.
const Dashboard = lazy(() => import('./paginas/Dashboard.jsx').then((m) => ({ default: m.Dashboard })));

const soloAdmin = (elemento) => (
  <Guarda rol="ADMIN">
    <Suspense fallback={<div className="vacio">Cargando…</div>}>{elemento}</Suspense>
  </Guarda>
);

export const enrutador = createBrowserRouter([
  { path: '/acceso', element: <Acceso /> },
  { path: '/cambiar-contrasena', element: <Guarda permitirCambioPendiente><CambiarContrasena /></Guarda> },
  {
    element: <Guarda><Marco /></Guarda>,
    children: [
      { index: true, element: <Navigate to="/pedidos" replace /> },
      { path: 'pedidos', element: <Pedidos /> },
      { path: 'pedidos/nuevo', element: <PedidoNuevo /> },
      { path: 'pedidos/:id', element: <PedidoDetalle /> },
      { path: 'dashboard', element: soloAdmin(<Dashboard />) },
      { path: 'movimientos', element: soloAdmin(<Movimientos />) },
      { path: 'consultorios', element: soloAdmin(<Consultorios />) },
      { path: 'usuarios', element: soloAdmin(<Usuarios />) },
      { path: 'catalogos', element: soloAdmin(<Catalogos />) },
      { path: '*', element: <Navigate to="/pedidos" replace /> },
    ],
  },
]);

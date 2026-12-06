import './zod.js';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import 'bootstrap/dist/css/bootstrap.min.css';
import './estilos.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router/dom';
import { enrutador } from './rutas.jsx';

// Si cualquier petición responde 401, la sesión se acabó: se borra y las guardas llevan al acceso.
const alFallar = (error) => {
  if (error?.estado === 401) clienteConsultas.setQueryData(['sesion'], null);
};
const clienteConsultas = new QueryClient({
  queryCache: new QueryCache({ onError: alFallar }),
  mutationCache: new MutationCache({ onError: alFallar }),
  defaultOptions: {
    queries: { retry: (n, e) => e?.estado >= 500 && n < 2, refetchOnWindowFocus: true, staleTime: 5_000 },
  },
});

createRoot(document.getElementById('raiz')).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <RouterProvider router={enrutador} />
    </QueryClientProvider>
  </StrictMode>,
);

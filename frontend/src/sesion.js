import { useQuery } from '@tanstack/react-query';
import { api } from './api.js';

/** Usuario de la sesión actual, o null si no hay sesión. */
export function useSesion() {
  return useQuery({
    queryKey: ['sesion'],
    queryFn: async () => {
      try {
        return (await api('/auth/sesion')).usuario;
      } catch (e) {
        if (e.estado === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

export const esAdmin = (u) => u?.rol === 'ADMIN';

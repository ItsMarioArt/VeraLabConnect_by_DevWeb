import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

/** react-hook-form con validación Zod en el navegador (el servidor vuelve a validar). */
export const useFormulario = (esquema, valores) =>
  useForm({ resolver: zodResolver(esquema), defaultValues: valores, mode: 'onTouched' });

/** Pasa los errores por campo que devuelve el servidor a los campos del formulario. */
export function errorDelServidor(error, setError) {
  for (const [campo, mensajes] of Object.entries(error?.detalles ?? {})) setError(campo, { message: mensajes[0] });
}

/** Props para un Form.Control de react-bootstrap ligado a un campo. */
export const campo = (form, nombre, opciones) => ({
  ...form.register(nombre, opciones),
  isInvalid: !!form.formState.errors[nombre],
  id: nombre,
});

export const mensaje = (form, nombre) => form.formState.errors[nombre]?.message;

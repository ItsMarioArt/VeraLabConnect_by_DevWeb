// Va antes que cualquier otro módulo (primer import de main.jsx). Sin esto, Zod 4 prueba si
// puede compilar validaciones con new Function, y la CSP de producción (sin 'unsafe-eval')
// lo reporta como bloqueo. Con jitless valida igual, sin eval.
import { config } from 'zod';

config({ jitless: true });

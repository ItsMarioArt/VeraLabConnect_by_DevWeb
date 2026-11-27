import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { logger } from './logger.js';
import { cargarSesion, verificarOrigen } from './auth/middleware.js';
import { rutasAuth } from './auth/rutas.js';
import { rutasCategorias, rutasTiposProtesis } from './admin/catalogos.js';
import { rutasConsultorios } from './admin/consultorios.js';
import { rutasUsuarios } from './admin/usuarios.js';
import { rutasDashboard, rutasMovimientos } from './finanzas/rutas.js';
import { rutasNotificaciones } from './notificaciones/rutas.js';
import { rutasPedidos } from './pedidos/rutas.js';
import { manejadorErrores, rutaNoEncontrada } from './lib/errores.js';

/**
 * Crea la app. Los límites son opciones para que cada prueba tenga sus propios
 * contadores en memoria. Con PM2 en un solo proceso, la memoria basta.
 */
export function crearApp({ limiteLoginPorIp = 10, limiteGeneralPorMinuto = 300 } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(helmet());
  app.use((req, res, next) => {
    const inicio = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
      logger.info({ metodo: req.method, ruta: req.originalUrl.split('?')[0], estado: res.statusCode, ms: Math.round(ms), usuario: req.usuario?.id }, 'petición');
    });
    next();
  });

  const api = express.Router();
  api.use(
    rateLimit({
      windowMs: 60_000,
      limit: limiteGeneralPorMinuto,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (req, res) =>
        res.status(429).json({ error: { codigo: 'DEMASIADAS_PETICIONES', mensaje: 'Demasiadas peticiones. Espera un momento.' } }),
    }),
  );
  api.use(verificarOrigen);
  api.use(express.json({ limit: '100kb' }));
  api.use(cargarSesion);
  // La API nunca se guarda en caché: las respuestas llevan datos de la sesión.
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  api.get('/salud', (req, res) => res.json({ ok: true }));
  api.use('/auth', rutasAuth({ limiteLoginPorIp }));
  api.use('/consultorios', rutasConsultorios);
  api.use('/usuarios', rutasUsuarios);
  api.use('/tipos-protesis', rutasTiposProtesis);
  api.use('/categorias-movimiento', rutasCategorias);
  api.use('/pedidos', rutasPedidos);
  api.use('/notificaciones', rutasNotificaciones);
  api.use('/movimientos', rutasMovimientos);
  api.use('/dashboard', rutasDashboard);

  api.use(rutaNoEncontrada);
  app.use('/api', api);
  app.use(rutaNoEncontrada);
  app.use(manejadorErrores);
  return app;
}

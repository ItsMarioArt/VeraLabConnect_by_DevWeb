import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo, /api va al backend local. En producción Nginx sirve dist/ y hace lo mismo,
// así frontend y API comparten origen y la cookie SameSite=Strict funciona.
const proxy = { '/api': { target: process.env.VITE_PROXY_API ?? 'http://127.0.0.1:3000', changeOrigin: false } };

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // VITE_PROXY_API permite apuntar a otro backend (lo usa Playwright).
    proxy,
  },
  build: { sourcemap: false },
  test: { environment: 'node', include: ['src/**/*.test.{js,jsx}'] },
  // vite preview sirve el build como en producción. CSP_PRUEBA (la de deploy/nginx) la usa
  // el e2e en modo producción para comprobar que la política no rompe la app.
  preview: { port: 5173, proxy, headers: process.env.CSP_PRUEBA ? { 'Content-Security-Policy': process.env.CSP_PRUEBA } : {} },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo, /api va al backend local. En producción Nginx sirve dist/ y hace lo mismo,
// así frontend y API comparten origen y la cookie SameSite=Strict funciona.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // VITE_PROXY_API permite apuntar a otro backend (lo usa Playwright).
    proxy: { '/api': { target: process.env.VITE_PROXY_API ?? 'http://127.0.0.1:3000', changeOrigin: false } },
  },
  build: { sourcemap: false },
  test: { environment: 'node', include: ['src/**/*.test.{js,jsx}'] },
  preview: { port: 5173 },
});

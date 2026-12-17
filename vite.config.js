import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Servidor de la emisora (HTTP). En producción el navegador nunca lo toca directamente:
// el audio pasa por el Worker de Cloudflare o por /api/radio-stream.
const RADIO_HOST = 'http://uk2freenew.listen2myradio.com:10718';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Proxy del directo: en `npm run dev` evita el bloqueo de contenido mixto.
      '/api/radio-stream': {
        target: RADIO_HOST,
        changeOrigin: true,
        rewrite: () => '/;',
      },
      // Estadísticas de la emisora en JSON (metadata).
      '/api/metadata': {
        target: RADIO_HOST,
        changeOrigin: true,
        rewrite: () => '/stats?sid=1&json=1',
      },
      // /api/cover solo existe como función edge: en local se usa el despliegue real.
      '/api/cover': {
        target: 'https://radio-webapp-eight.vercel.app',
        changeOrigin: true,
      },
    },
  },
});

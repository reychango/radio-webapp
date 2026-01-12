import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Proxy para el stream de la radio
      '/api/radio-stream': {
        target: 'http://uk2freenew.listen2myradio.com:10718',
        changeOrigin: true,
        rewrite: (path) => '/;',
      },
      // Proxy para los stats/metadatos (formato JSON)
      '/api/metadata': {
        target: 'http://uk2freenew.listen2myradio.com:10718',
        changeOrigin: true,
        rewrite: (path) => '/stats?sid=1&json=1',
      },
    },
  },
})

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Changes rarely, so returning visitors keep it cached across our own releases.
        // One file for the icons in use, instead of thirty of a few hundred bytes each.
        manualChunks: { vendor: ['react', 'react-dom', 'react-router-dom', 'zustand'], icons: ['lucide-react'] },
      },
    },
  },
  server: {
    host: true, // listen on 0.0.0.0 so phones/tablets on the same wifi can connect via your local IP
    port: 6060,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:8000', ws: true, changeOrigin: true },
    },
  },
});

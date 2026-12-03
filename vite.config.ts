import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  base: '/danush/',
  server: { host: '0.0.0.0', allowedHosts: true },
  build: { chunkSizeWarningLimit: 1600 },
});

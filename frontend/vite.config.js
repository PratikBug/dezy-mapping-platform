import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const api = process.env.API_URL || 'http://localhost:3000';
export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  server: { proxy: { '/api': api, '/ws': { target: api, ws: true } } },
  preview: { proxy: { '/api': api, '/ws': { target: api, ws: true } } },
});

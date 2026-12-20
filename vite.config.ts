import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error Pure ESM JS server module
import { handleApiRequest } from './server/storageService.mjs';

function localStorageApiPlugin(): Plugin {
  return {
    name: 'trpg-map-local-storage-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          next();
          return;
        }
        handleApiRequest(req, res).catch(next);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), localStorageApiPlugin()],
  server: {
    port: 5173,
    open: true,
  },
});

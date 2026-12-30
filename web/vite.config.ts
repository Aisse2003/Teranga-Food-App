import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Quatre sites indépendants : SITE = restaurant, admin, accueil ou carte (voir scripts/sites.mjs).
const site = process.env.SITE ?? 'restaurant';
export default defineConfig({
  root: resolve(import.meta.dirname, site), base: `/${site}/`, plugins: [react()], build: { outDir: resolve(import.meta.dirname, '../server/sites', site), emptyOutDir: true },
  // En développement, l'API et la carte viennent du serveur Teranga Food.
  server: { port: site === 'admin' ? 5174 : 5173, proxy: Object.fromEntries(['/api', '/carte'].map((c) => [c, 'http://localhost:4000'])) },
});

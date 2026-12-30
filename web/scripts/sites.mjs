// node scripts/sites.mjs              construit les quatre sites dans le serveur
// node scripts/sites.mjs admin        lance un seul site en développement
import { createServer } from 'vite';
const seul = process.argv[2];
if (seul) { process.env.SITE = seul; const s = await createServer({ configFile: './vite.config.ts' }); await s.listen(); s.printUrls(); }
else {
  const { spawnSync } = await import('node:child_process');
  for (const site of ['restaurant', 'admin', 'accueil', 'carte']) { const r = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { stdio: 'inherit', env: { ...process.env, SITE: site } }); if (r.status) process.exit(r.status); }
}

// node scripts/lancer.cjs client|livreur [options d'Expo]      node scripts/lancer.cjs sites : construit les deux sites web du serveur.
const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');
const [appli, ...options] = process.argv.slice(2), racine = resolve(__dirname, '..');
const expo = (nom, args, chemin) => { const r = spawnSync(process.execPath, [require.resolve('expo/bin/cli'), ...args], { cwd: racine, stdio: 'inherit', env: { ...process.env, APPLI: nom, ...(chemin && { CHEMIN_SITE: chemin }) } }); if (r.status) process.exit(r.status); };
if (appli === 'sites') for (const nom of ['client', 'livreur']) expo(nom, ['export', '--platform', 'web', '--clear', '--output-dir', `../server/sites/${nom}`], `/${nom}`);
else expo(appli === 'livreur' ? 'livreur' : 'client', ['start', '--clear', ...options]);

import { existsSync } from 'node:fs';
import { connect } from 'node:net';
import { contientComptesDemo } from './activite.ts';
import { dossierDonnees, ouvrirBase } from './db.ts';
import { installer, remplir } from './exemples.ts';

if (existsSync('.env')) process.loadEnvFile('.env');
export const { PORT = '4000', DATABASE_URL, MODE_DEMO = 'true', DEMO_SECONDES = '8', ORIGINES_WEB = '', NODE_ENV } = process.env;
export const demo = MODE_DEMO === 'true';

export const portOccupe = () => new Promise<boolean>((fini) => { const s = connect(Number(PORT), '127.0.0.1').on('connect', () => { s.destroy(); fini(true); }).on('error', () => fini(false)); });

/** Ouvre la base et y met le nécessaire. Hors démonstration, refuse une base qui contient les comptes publics. */
export async function preparerBase() {
  const base = await ouvrirBase(DATABASE_URL || undefined, dossierDonnees(demo));
  if (demo) await remplir(base, true);
  else {
    if (await contientComptesDemo(base)) { await base.fermer(); throw new Error('Cette base contient les comptes de démonstration, dont le mot de passe est public. Utilisez une base vide pour la vraie plateforme.'); }
    await installer(base, false);
  }
  return base;
}

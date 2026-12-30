import { changerStatut, interrompre, terminer } from './commandes.ts';
import { reglage, type Contexte } from './outils.ts';

const SUITE: Record<string, Record<string, string>> = {
  livraison: { en_attente: 'confirmee', confirmee: 'en_preparation', en_preparation: 'prete', prete: 'recuperee', recuperee: 'en_livraison', en_livraison: 'livree' },
  retrait: { en_attente: 'confirmee', confirmee: 'en_preparation', en_preparation: 'prete', prete: 'remise' },
};
/**
 * « Avance automatique » : joue le restaurant et le livreur pour montrer l'application client seule.
 * S'active dans Administration > Réglages. Désactivée par défaut. Ne touche pas aux missions prises par un vrai livreur.
 */
export async function avancerDemo(ctx: Contexte, secondes: number) {
  if (!(await reglage(ctx.base, 'avance_automatique'))) return;
  const t = ctx.maintenant(), avant = new Date(t.getTime() - secondes * 1000);
  const encours = await ctx.base.q<{ id: number }>(`SELECT c.id FROM commandes c WHERE livreur_id IS NULL AND statut NOT IN ('livree','remise','refusee','annulee','echec')
    AND (SELECT max(survenu_le) FROM evenements_commande WHERE commande_id=c.id) <= $1`, [avant]);
  for (const { id } of encours) await ctx.base.transaction(async (tx) => {
    const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 FOR UPDATE', [id]), suivant = SUITE[c.mode][c.statut];
    if (!suivant || c.livreur_id) return;
    if (c.statut === 'en_attente' && (await tx.q(`SELECT 1 FROM lignes_commande WHERE commande_id=$1 AND remarque ILIKE '%refus%'`, [id])).length) return interrompre(tx, id, 'refusee', 'Plat épuisé', 'démo', t);
    if (suivant === 'recuperee') await tx.q(`UPDATE commandes SET livreur='Livreur de démo' WHERE id=$1`, [id]);
    if (suivant === 'livree' || suivant === 'remise') return terminer(tx, c as any, suivant, 'démo', t);
    await changerStatut(tx, id, suivant, 'démo', t);
  });
  await ctx.base.q(`UPDATE reservations SET statut='confirmee' WHERE statut='demandee' AND cree_le <= $1`, [avant]);
}

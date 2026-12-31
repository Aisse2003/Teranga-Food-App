import { createHmac, timingSafeEqual } from 'node:crypto';
import { ErreurMetier } from './outils.ts';

export interface SessionDexpay { reference: string; amount: number; currency: string; payment_url: string; isSandbox: boolean; status: 'initiated' | 'pending' | 'processing' | 'completed' | 'cancelled' | 'failed' | 'refund_pending' | 'refunded' | 'partially_refunded' }
export type Dexpay = NonNullable<ReturnType<typeof creerDexpay>>;
/** DEXPAY refuse un encaissement plus petit. */
export const MINIMUM = 100;
const indisponible = () => new ErreurMetier(503, 'Le service de paiement ne répond pas. Réessayez dans un instant.', 'paiement');

/** Accès à DEXPAY (Wave, Orange Money, carte), ou null sans clés. Les clés ne sortent jamais d'ici : ni journal, ni message. */
export function creerDexpay(env: Record<string, string | undefined>) {
  const publique = env.DEXPAY_PUBLIC_KEY ?? '', secrete = env.DEXPAY_API_SECRET ?? '', reel = secrete.startsWith('sk_live_');
  if (!publique && !secrete) return null;
  const api = (env.DEXPAY_API_URL ?? '').replace(/\/$/, ''), site = (env.ADRESSE_PUBLIQUE ?? '').replace(/\/$/, '');
  if (!publique || !secrete) throw new Error('DEXPAY_PUBLIC_KEY et DEXPAY_API_SECRET vont ensemble.');
  if (publique.startsWith('pk_live_') !== reel) throw new Error('Les deux clés DEXPAY doivent venir du même environnement (test ou réel).');
  if (reel && env.NODE_ENV !== 'production') throw new Error('Clés DEXPAY réelles refusées hors production (NODE_ENV=production) : utilisez les clés de test.');
  for (const [nom, adresse] of [['DEXPAY_API_URL', api], ['ADRESSE_PUBLIQUE', site]]) if (!/^https:\/\/[^/]+\.[^/]+/.test(adresse)) throw new Error(`${nom} doit être une adresse publique en https : DEXPAY refuse les autres.`);

  /** Vrai dès que DEXPAY accepte nos clés depuis ce serveur ; faux s'il les refuse (clé, ou adresse IP non autorisée). */
  let pret: boolean | null = null;

  async function appeler<T>(methode: 'GET' | 'POST', chemin: string, corps?: object): Promise<T | null> {
    let statut: number, texte: string;
    try {
      const r = await fetch(api + chemin, { method: methode, headers: { 'x-api-key': publique, 'x-api-secret': secrete, 'Content-Type': 'application/json', Accept: 'application/json' }, body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(12_000) });
      statut = r.status; texte = await r.text();
    } catch (e) { console.error(`DEXPAY injoignable : ${(e as Error).name}`); throw indisponible(); }
    if (statut === 401 || statut === 403) pret = false; else if (statut < 500) pret = true;
    if (methode === 'GET' && statut === 404) return null;
    let donnees: any = null;
    try { donnees = JSON.parse(texte); } catch { /* réponse illisible : traitée comme un refus */ }
    if (statut >= 400 || !donnees) { console.error(`DEXPAY a refusé la demande : HTTP ${statut} ${String(donnees?.message ?? '').slice(0, 200)}`); throw indisponible(); }
    return donnees;
  }

  return {
    essai: !reel,
    pret: () => pret,
    /** Relit une référence qui n'existe pas : aucun paiement n'est créé. */
    controler: () => appeler('GET', '/checkout-sessions/controle-acces').then(() => {}, () => {}),
    async ouvrir(p: { reference: string; objet: string; montant: number; expireLe: Date }): Promise<string> {
      const retour = `${site}/client/payer/${p.reference}`;
      const r = await appeler<{ data: SessionDexpay }>('POST', '/checkout-sessions', { reference: p.reference, item_name: p.objet.slice(0, 120), amount: p.montant, currency: 'XOF', success_url: retour, failure_url: retour, webhook_url: `${site}/api/paiements/dexpay`, is_one_shot_payment: true, client_support_fee: env.DEXPAY_CLIENT_PAIE_LES_FRAIS === 'true', expires_at: p.expireLe.toISOString() });
      return r!.data.payment_url;
    },
    /** Seul statut qui compte : relu chez DEXPAY, jamais déduit d'une notification ni de la page de retour. */
    lire: (reference: string) => appeler<SessionDexpay>('GET', `/checkout-sessions/${encodeURIComponent(reference)}`),
    /** En-tête X-Webhook-Signature : HMAC-SHA256 du corps exact avec la clé secrète, en hexadécimal. */
    signe: (corps: Buffer, signature: unknown) => typeof signature === 'string' && /^[0-9a-f]{64}$/i.test(signature) && timingSafeEqual(createHmac('sha256', secrete).update(corps).digest(), Buffer.from(signature, 'hex')),
    /** Ce qui empêche d'attribuer la session au paiement, ou null si tout correspond. */
    ecart: (s: SessionDexpay, p: { reference: string; montant: number }) => s.reference !== p.reference ? 'référence différente' : Number(s.amount) !== p.montant || s.currency !== 'XOF' ? `montant différent (${s.amount} ${s.currency})` : !!s.isSandbox === reel ? 'environnement différent (test ou réel)' : null,
  };
}

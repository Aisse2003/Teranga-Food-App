import { refuser } from './outils.ts';

export interface Courriel { envoyer(a: string, sujet: string, texte: string): Promise<void>; }

/** Envoi d'e-mails par Resend (https://resend.com), ou null sans clé. La clé ne sort jamais d'ici. */
export function creerCourriel(env: Record<string, string | undefined>): Courriel | null {
  const cle = env.RESEND_API_KEY, de = env.COURRIEL_EXPEDITEUR;
  if (!cle) return null;
  if (!de) throw new Error('COURRIEL_EXPEDITEUR est obligatoire avec RESEND_API_KEY, par exemple : Teranga Food <code@terangafood.app>');
  return {
    async envoyer(a, sujet, texte) {
      let statut = 0;
      try {
        statut = (await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: de, to: [a], subject: sujet, text: texte }), signal: AbortSignal.timeout(12_000) })).status;
      } catch (e) { console.error(`Resend injoignable : ${(e as Error).name}`); }
      if (statut >= 200 && statut < 300) return;
      if (statut) console.error(`Resend a refusé l’envoi : HTTP ${statut}`);
      refuser('Le code n’a pas pu être envoyé. Vérifiez votre e-mail, puis réessayez.', 'courriel', 503);
    },
  };
}

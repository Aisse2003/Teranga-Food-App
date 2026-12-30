import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Base } from './db.ts';
import { chiffrerMotDePasse, verifierMotDePasse } from './outils.ts';

/** Comptes de démonstration, affichés sur les écrans de connexion en mode démo seulement. */
export const COMPTES_DEMO = [
  { role: 'client', nom: 'Aïssatou Diop', detail: 'Cliente à Mermoz', telephone: '770000400' },
  { role: 'restaurant', nom: 'Awa Ndiaye', detail: 'Gérante, La Marmite d’Awa', telephone: '770000100' },
  { role: 'restaurant', nom: 'Khady Sow', detail: 'Commandes, La Marmite d’Awa', telephone: '770000101' },
  { role: 'restaurant', nom: 'Modou Fall', detail: 'Gérant, Dibiterie Baobab Rouge', telephone: '770000110' },
  { role: 'livreur', nom: 'Moussa Sarr', detail: 'Moto, Ouakam et Mermoz', telephone: '770000200' },
  { role: 'livreur', nom: 'Ousmane Thiam', detail: 'Tricycle, Fann et Mermoz', telephone: '770000201' },
  { role: 'admin', nom: 'Mariama Bâ', detail: 'Administratrice', telephone: '770000300' },
  { role: 'admin', nom: 'Serigne Gueye', detail: 'Finances', telephone: '770000301' },
].map((c) => ({ ...c, motDePasse: 'demo1234' }));

/** Vrai si la base contient un compte professionnel ouvert avec le mot de passe public de la démonstration. */
export async function contientComptesDemo(base: Base) {
  const comptes = await base.q<{ mot_de_passe: string }>('SELECT mot_de_passe FROM comptes_pro WHERE telephone = ANY($1)', [COMPTES_DEMO.map((c) => `+221${c.telephone}`)]);
  for (const c of comptes) if (await verifierMotDePasse('demo1234', c.mot_de_passe)) return true;
  return false;
}

/** Une semaine de commandes fictives, pour que les tableaux de bord ne soient pas vides. */
export async function creerActivite(base: Base) {
  const specimen = readFileSync(new URL('../exemples/document-fictif.png', import.meta.url));
  const mdp = await chiffrerMotDePasse('demo1234'), maintenant = Date.now(), jour0 = Math.floor(maintenant / 86_400_000) * 86_400_000;
  let graine = 7;
  const alea = (n: number) => { graine = (graine * 16807) % 2147483647; return graine % n; }; // Toujours les mêmes données.
  await base.transaction(async (tx) => {
    const id = async (nom: string) => (await tx.q<{ id: number }>('SELECT id FROM restaurants WHERE nom=$1', [nom]))[0].id;
    const marmite = await id('La Marmite d’Awa'), dibi = await id('Dibiterie Baobab Rouge');
    const pro = async (role: string, nom: string, tel: string, fonction: string, resto: number | null = null) => (await tx.q<{ id: number }>('INSERT INTO comptes_pro (role,nom,telephone,mot_de_passe,fonction,restaurant_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [role, nom, '+221' + tel, mdp, fonction, resto]))[0].id;
    await pro('restaurant', 'Awa Ndiaye', '770000100', 'Gérant', marmite); await pro('restaurant', 'Khady Sow', '770000101', 'Commandes', marmite); await pro('restaurant', 'Seynabou Ba', '770000102', 'Cuisine', marmite); await pro('restaurant', 'Modou Fall', '770000110', 'Gérant', dibi);
    await pro('admin', 'Mariama Bâ', '770000300', 'Administrateur'); await pro('admin', 'Serigne Gueye', '770000301', 'Finances'); await pro('admin', 'Coumba Diallo', '770000302', 'Assistance');
    const livreur = async (nom: string, tel: string, moyen: string, statut: string, zones: string[]) => {
      const l = await pro('livreur', nom, tel, 'Livreur');
      await tx.q('INSERT INTO livreurs (compte_id,statut,moyen,urgence,disponible) VALUES ($1,$2,$3,$4,$5)', [l, statut, moyen, 'Contact fictif', statut === 'valide']);
      for (const [i, z] of zones.entries()) await tx.q('INSERT INTO livreur_zones VALUES ($1,$2,$3)', [l, z, i === 0]);
      for (const nature of moyen === 'Vélo' ? ['identite'] : ['identite', 'permis', 'carte_grise', 'assurance']) { const image = randomUUID(); await tx.q('INSERT INTO images VALUES ($1,$2,$3,true,$4)', [image, 'image/png', specimen, l]); await tx.q('INSERT INTO documents VALUES ($1,$2,$3)', [l, nature, image]); }
      return l;
    };
    const moussa = await livreur('Moussa Sarr', '770000200', 'Moto', 'valide', ['Ouakam', 'Mermoz-Sacré-Cœur']), ousmane = await livreur('Ousmane Thiam', '770000201', 'Tricycle', 'valide', ['Fann-Point E-Amitié', 'Mermoz-Sacré-Cœur']);
    await livreur('Babacar Sy', '770000202', 'Vélo', 'en_attente', ['Yoff']);
    const [grill] = await tx.q<{ id: number }>(`INSERT INTO restaurants (nom,cuisine,description,commune,adresse,latitude,longitude,illustration,actif,statut,telephone) VALUES ('Grill du Phare','Grillades','','Ouakam','Ouakam, près du phare',14.7225,-17.5005,'dibi',false,'en_attente','+221770000120') RETURNING id`);
    await pro('restaurant', 'Pape Diallo', '770000120', 'Gérant', grill.id);

    for (const nature of ['registre', 'responsable']) { const image = randomUUID(); await tx.q('INSERT INTO images VALUES ($1,$2,$3,true,NULL)', [image, 'image/png', specimen]); await tx.q('INSERT INTO documents_restaurant VALUES ($1,$2,$3)', [grill.id, nature, image]); }
    for (const [nom, places, espace] of [['Table 1', 2, 'Salle'], ['Table 2', 4, 'Salle'], ['Table 3', 4, 'Terrasse'], ['Table 4', 6, 'Terrasse'], ['Grande table', 8, 'Familial']]) await tx.q('INSERT INTO tables_salle (restaurant_id,nom,places,espace) VALUES ($1,$2,$3,$4)', [marmite, nom, places, espace]);
    const date = (j: number) => new Date(jour0 + j * 86_400_000).toISOString().slice(0, 10);
    await tx.q(`INSERT INTO bannieres (titre,texte,image,restaurant_id,sponsorise,debut,fin) VALUES ('Le thiéb de midi, livré chez vous','10 % avec BIENVENUE','/api/photos/thieb.jpg',NULL,false,$1,$2), ('Dibi au feu de bois','Baobab Rouge, à Ouakam','/api/photos/dibi.jpg',$3,true,$1,$2)`, [date(-3), date(27), dibi]);

    const clients: number[] = [], communes = ['Mermoz-Sacré-Cœur', 'Ouakam', 'Mermoz-Sacré-Cœur', 'Fann-Point E-Amitié', 'Ouakam', 'Mermoz-Sacré-Cœur'];
    for (const [i, nom] of ['Aïssatou Diop', 'Fatou Ndour', 'Cheikh Bamba', 'Rokhaya Mbaye', 'Ibrahima Diouf', 'Khadim Lo'].entries()) {
      const [u] = await tx.q<{ id: number }>('INSERT INTO utilisateurs (nom,telephone,mot_de_passe,verifie) VALUES ($1,$2,$3,true) RETURNING id', [nom, `+22177000040${i}`, mdp]);
      await tx.q(`INSERT INTO adresses (utilisateur_id,libelle,commune,repere,principale,latitude,longitude) VALUES ($1,'Maison',$2,'Portail bleu, près de la pharmacie',true,$3,$4)`, [u.id, communes[i], ...({ 'Mermoz-Sacré-Cœur': [14.7105, -17.4712], Ouakam: [14.7225, -17.4885], 'Fann-Point E-Amitié': [14.697, -17.463] }[communes[i]]!.map((x) => x - i * 0.0004))]);
      clients.push(u.id);
    }
    const plats = await tx.q('SELECT id, restaurant_id, nom, prix FROM plats WHERE disponible ORDER BY id'), zones = await tx.q('SELECT * FROM zones_livraison'), restos = [...new Set(plats.map((p) => p.restaurant_id as number))];
    const commander = async (quand: number, resto: number, client: number, statut: string, choix?: [string, number][], moyen?: string) => {
      const carte = plats.filter((p) => p.restaurant_id === resto), lignes: any[] = choix ? choix.map(([nom, n]) => ({ ...carte.find((p) => p.nom === nom)!, n })) : [{ ...carte[alea(carte.length - 1)], n: 1 + alea(2) }, { ...carte[carte.length - 1], n: 1 + alea(2) }];
      const zone = zones.find((z) => z.restaurant_id === resto && z.commune === communes[client]), mode = zone && (choix || alea(6)) ? 'livraison' : 'retrait', st = mode === 'retrait' && statut === 'livree' ? 'remise' : statut;
      const sous = lignes.reduce((s, l) => s + l.prix * l.n, 0), frais = mode === 'livraison' ? zone!.frais : 0, paie = moyen ?? ['Wave', 'Orange Money', 'Espèces', 'Wave', 'Carte bancaire'][alea(5)], fini = ['livree', 'remise'].includes(st);
      const liv = mode === 'livraison' && fini ? (communes[client] === 'Fann-Point E-Amitié' ? ousmane : moussa) : null, h = (min: number) => new Date(Math.min(quand + min * 60_000, maintenant));
      const [r] = await tx.q('SELECT commune FROM restaurants WHERE id=$1', [resto]);
      const [c] = await tx.q<{ id: number }>(`INSERT INTO commandes (numero,cle,utilisateur_id,restaurant_id,mode,statut,adresse,commune,sous_total,reduction,frais_livraison,total,moyen_paiement,statut_paiement,code_remise,motif,livreur,livreur_id,gain_livreur,commission,arrivee_prevue,cree_le)
        VALUES ('TF-' || nextval('numero_commande'),$1,$2,$3,$4,$5,$6,$7,$8,0,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING id`, [`exemple-${quand}-${resto}-${client}`, clients[client], resto, mode, st, mode === 'livraison' ? `Maison, ${communes[client]}. Portail bleu, près de la pharmacie` : null, mode === 'livraison' ? communes[client] : null, sous, frais, sous + frais, paie,
        fini ? 'paye' : st === 'refusee' ? (paie === 'Espèces' ? 'annule' : 'rembourse') : paie === 'Espèces' ? 'a_encaisser' : 'paye', String(1000 + alea(9000)), st === 'refusee' ? 'Plat épuisé' : null, liv === moussa ? 'Moussa S.' : liv ? 'Ousmane T.' : null, liv, liv ? 800 + (r.commune !== communes[client] ? 300 : 0) : 0, fini ? Math.round(sous / 10) : 0, h(35), new Date(quand)]);
      for (const l of lignes) await tx.q(`INSERT INTO lignes_commande (commande_id,plat_id,nom,options,option_ids,prix_unitaire,quantite) VALUES ($1,$2,$3,'','{}',$4,$5)`, [c.id, l.id, l.nom, l.prix, l.n]);
      if (mode === 'livraison') await tx.q('UPDATE commandes SET latitude=a.latitude, longitude=a.longitude FROM adresses a WHERE a.utilisateur_id=commandes.utilisateur_id AND commandes.id=$1', [c.id]);
      const etapes = st === 'refusee' ? ['en_attente', 'refusee'] : st === 'en_attente' ? ['en_attente'] : ['en_attente', 'confirmee', 'en_preparation', ...(fini ? ['prete', ...(mode === 'livraison' ? ['recuperee', 'en_livraison'] : []), st] : [])];
      for (const [i, e] of etapes.entries()) await tx.q('INSERT INTO evenements_commande (commande_id,statut,auteur,survenu_le) VALUES ($1,$2,$3,$4)', [c.id, e, 'exemple', h(i * 5)]);
      return c.id;
    };
    const finies: number[] = [];
    const moments = Array.from({ length: 7 }, (_, i) => Array.from({ length: i < 4 ? 9 : 12 }, (_, k) => jour0 - (6 - i) * 86_400_000 + (k % 2 ? 19 : 12) * 3_600_000 + alea(110) * 60_000)).flat().sort((a, b) => a - b);
    for (const [k, quand] of moments.entries()) {
      if (quand > maintenant - 50 * 60_000) continue;
      const refus = k % 17 === 9, c = await commander(quand, k % 3 === 0 ? marmite : restos[alea(restos.length)], alea(6), refus ? 'refusee' : 'livree');
      if (!refus) finies.push(c);
    }
    // Les espèces d'avant aujourd'hui ont déjà été reversées.
    for (const l of [moussa, ousmane]) {
      const [x] = await tx.q(`SELECT coalesce(sum(total),0)::int AS n FROM commandes WHERE livreur_id=$1 AND moyen_paiement='Espèces' AND cree_le < $2`, [l, new Date(jour0 - 86_400_000)]);
      if (x.n) await tx.q(`INSERT INTO reversements (livreur_id,montant,moyen,statut,cree_le) VALUES ($1,$2,'Wave','confirme',$3)`, [l, x.n, new Date(jour0 - 3_600_000)]);
    }
    for (const [i, [repas, service, texte, publie]] of ([[5, 5, 'Très bon, et encore chaud à l’arrivée.', true], [4, 5, 'Bien servi, un peu trop pimenté pour moi.', true], [5, 4, 'Le goût de la maison !', false]] as [number, number, string, boolean][]).entries()) {
      const c = finies[finies.length - 2 - i * 3], [r] = await tx.q('SELECT restaurant_id FROM commandes WHERE id=$1', [c]);
      await tx.q('INSERT INTO avis (commande_id,restaurant_id,repas,service,commentaire,modere) VALUES ($1,$2,$3,$4,$5,$6)', [c, r.restaurant_id, repas, service, texte, publie]);
      await tx.q('UPDATE restaurants SET note_somme=note_somme+$2, note_nombre=note_nombre+1 WHERE id=$1', [r.restaurant_id, repas]);
    }
    const litige = await commander(maintenant - 3 * 3_600_000, marmite, 5, 'livree', [['Thiéboudienne rouge', 1], ['Jus de bissap', 2]], 'Wave');
    await tx.q(`INSERT INTO reclamations (utilisateur_id,commande_id,motif,message,cree_le) VALUES ($1,$2,'Commande incomplète','Il manque les deux jus de bissap.',$3)`, [clients[5], litige, new Date(maintenant - 2 * 3_600_000)]);
    await commander(maintenant - 60_000, marmite, 1, 'en_attente', [['Mafé bœuf', 2]], 'Espèces');
    await commander(maintenant - 8 * 60_000, marmite, 4, 'en_preparation', [['Yassa poulet', 2], ['Jus de bissap', 1]], 'Orange Money');
    for (const [i, jours, h, n, espace, statut] of [[0, 2, 20, 4, 'Terrasse', 'confirmee'], [2, 2, 20.5, 6, 'Familial', 'demandee'], [3, 1, 13, 2, 'Salle', 'demandee']] as [number, number, number, number, string, string][])
      await tx.q(`INSERT INTO reservations (numero,cle,utilisateur_id,restaurant_id,prevue_le,personnes,espace,avance,moyen_paiement,statut,statut_paiement,cree_le) VALUES ('R-' || nextval('numero_reservation'),$1,$2,$3,$4,$5,$6,5000,'Wave',$7,'paye',$8)`, [`exemple-${i}`, clients[i], marmite, new Date(jour0 + jours * 86_400_000 + h * 3_600_000), n, espace, statut, new Date(maintenant)]);
  });
}

import { readFileSync } from 'node:fs';
import { creerActivite } from './activite.ts';
import type { Base } from './db.ts';

/** Restaurants fictifs, repris des maquettes. À remplacer par les vrais avant le lancement. */
const h = (ouvre: number, ferme: number) => [ouvre * 60, ferme * 60] as const;
const portions = [['portion', 'Grande portion', 1000]] as const;

const restaurants = [
  { nom: 'La Marmite d’Awa', cuisine: 'Cuisine sénégalaise', description: 'Plats du jour cuisinés sur place.', commune: 'Mermoz-Sacré-Cœur', adresse: 'Mermoz, près de la pharmacie', lat: 14.7065, lng: -17.4735, illus: '/api/photos/thieb.jpg', reservation: true, avance: 5000, prep: 20, note: [47, 10], horaires: h(8, 24),
    zones: [['Mermoz-Sacré-Cœur', 1000, 3000, 25, 35], ['Ouakam', 1000, 3000, 30, 40], ['Fann-Point E-Amitié', 1500, 5000, 35, 45], ['Yoff', 2000, 8000, 45, 60]],
    plats: [
      ['Thiéboudienne rouge', 'Riz rouge, poisson, carotte, chou et aubergine', 'Plats', 3500, 20, '/api/photos/thieb.jpg', 'Poisson', [...portions, ['supplement', 'Légumes en plus', 500], ['supplement', 'Poisson en plus', 1000], ['retirer', 'Sans piment', 0]]],
      ['Yassa poulet', 'Oignons confits, citron, riz blanc', 'Plats', 3000, 20, '/api/photos/yassa-poulet.jpg', 'Moutarde', [...portions, ['supplement', 'Poulet en plus', 1000], ['retirer', 'Sans piment', 0]]],
      ['Mafé bœuf', 'Sauce arachide, carottes, riz', 'Plats', 3000, 25, '/api/photos/mafe.jpg', 'Arachide', [...portions, ['retirer', 'Sans piment', 0]]],
      ['Jus de bissap', 'Hibiscus et menthe, 33 cl', 'Boissons', 800, 2, '/api/photos/bissap.jpg', '', [['retirer', 'Sans sucre ajouté', 0]]],
      ['Thiakry', 'Mil et lait caillé sucré', 'Desserts', 1500, 5, '/api/photos/thiakry.jpg', 'Lait, gluten', [], false],
    ] },
  { nom: 'Dibiterie Baobab Rouge', cuisine: 'Grillades', description: 'Viandes grillées au feu de bois.', commune: 'Ouakam', adresse: 'Ouakam, à côté du marché', lat: 14.7235, lng: -17.4905, illus: '/api/photos/dibi.jpg', reservation: false, avance: 0, prep: 25, note: [45, 10], horaires: h(11, 24),
    zones: [['Ouakam', 1000, 3000, 25, 35], ['Mermoz-Sacré-Cœur', 1500, 4000, 35, 45], ['Yoff', 1500, 4000, 35, 45]],
    plats: [
      ['Brochettes de dibi, frites et salade', 'Viande grillée, oignons, moutarde, frites', 'Plats', 4500, 25, '/api/photos/dibi.jpg', 'Moutarde, œuf', [...portions, ['supplement', 'Frites en plus', 500], ['retirer', 'Sans moutarde', 0]]],
      ['Jus de bissap', 'Hibiscus et menthe, 33 cl', 'Boissons', 700, 2, '/api/photos/bissap.jpg', '', [['retirer', 'Sans sucre ajouté', 0]]],
    ] },
  { nom: 'La Terrasse du 14', cuisine: 'Poissons et grillades', description: 'Salle et terrasse, face à la mer.', commune: 'Ouakam', adresse: 'Ouakam, route de la corniche', lat: 14.7184, lng: -17.4938, illus: '/api/photos/yassa-poisson.jpg', reservation: true, avance: 0, prep: 25, note: [43, 10], horaires: h(11, 24),
    zones: [['Ouakam', 1000, 3000, 30, 40], ['Mermoz-Sacré-Cœur', 1500, 5000, 30, 40]],
    plats: [
      ['Yassa au poisson', 'Poisson entier grillé, oignons, couscous de légumes', 'Plats', 5500, 25, '/api/photos/yassa-poisson.jpg', 'Poisson', [['supplement', 'Oignons en plus', 300], ['retirer', 'Sans piment', 0]]],
      ['Jus de bissap', 'Hibiscus et menthe, 33 cl', 'Boissons', 1000, 2, '/api/photos/bissap.jpg', '', [['retirer', 'Sans sucre ajouté', 0]]],
    ] },
  { nom: 'Pâtisserie Kandia', cuisine: 'Goûter et douceurs', description: 'Fatayas et desserts maison.', commune: 'Mermoz-Sacré-Cœur', adresse: 'Sacré-Cœur 3', lat: 14.7125, lng: -17.4655, illus: '/api/photos/fataya.jpg', reservation: false, avance: 0, prep: 10, note: [48, 10], horaires: h(7, 21),
    zones: [['Mermoz-Sacré-Cœur', 800, 2000, 20, 30], ['Fann-Point E-Amitié', 1000, 3000, 25, 35]],
    plats: [
      ['Fatayas au poisson, 6 pièces', 'Chaussons frits, sauce tomate', 'Plats', 2000, 10, '/api/photos/fataya.jpg', 'Poisson, gluten', [['supplement', 'Sauce en plus', 200]]],
      ['Thiakry maison', 'Mil et lait caillé sucré', 'Desserts', 1200, 5, '/api/photos/thiakry.jpg', 'Lait, gluten', []],
      ['Jus de bissap', 'Hibiscus et menthe, 33 cl', 'Boissons', 800, 2, '/api/photos/bissap.jpg', '', [['retirer', 'Sans sucre ajouté', 0]]],
    ] },
  { nom: 'Chez Tonton', cuisine: 'Cuisine rapide', description: 'Ouvert jour et nuit.', commune: 'Mermoz-Sacré-Cœur', adresse: 'Mermoz, avenue principale', lat: 14.7015, lng: -17.469, illus: '/api/photos/mafe.jpg', reservation: false, avance: 0, prep: 15, note: [0, 0], horaires: h(0, 24),
    zones: [['Mermoz-Sacré-Cœur', 1000, 2000, 25, 35], ['Ouakam', 1500, 3000, 35, 45], ['Fann-Point E-Amitié', 1000, 2000, 25, 35], ['Yoff', 2000, 5000, 45, 60]],
    plats: [
      ['Mafé express', 'Bœuf, sauce arachide, riz', 'Plats', 2500, 15, '/api/photos/mafe.jpg', 'Arachide', [...portions]],
      ['Yassa express', 'Poulet, oignons, riz', 'Plats', 2500, 15, '/api/photos/yassa-poulet.jpg', 'Moutarde', [...portions]],
      ['Fatayas, 4 pièces', 'Chaussons frits au poisson', 'Plats', 1500, 10, '/api/photos/fataya.jpg', 'Poisson, gluten', []],
      ['Jus de bissap', 'Hibiscus et menthe, 33 cl', 'Boissons', 700, 2, '/api/photos/bissap.jpg', '', [['retirer', 'Sans sucre ajouté', 0]]],
    ] },
] as const;

/** Règles du chapitre 14 du cahier des charges. valide = false tant que ATAABA n'a pas tranché. */
const reglages: [string, number, string][] = [
  ['annulation_reservation_heures', 24, 'Avance remboursée si la réservation est annulée au moins ce nombre d’heures avant (décision 16)'],
  ['commission_pourcent', 10, 'Commission sur les articles, en % (décision 2)'],
  ['gain_base', 800, 'Gain du livreur par course, en F (décision 9)'],
  ['gain_autre_commune', 300, 'Supplément si le client est dans une autre commune, en F (décision 9)'],
  ['plafond_especes', 50000, 'Espèces qu’un livreur peut garder avant blocage, en F (décision 7)'],
  ['preuve_photo', 1, 'Livraison déjà payée : accepter une photo à la place du code (1 oui, 0 non)'],
  ['avance_automatique', 0, 'Démonstration : faire avancer les commandes sans restaurant ni livreur (1 oui, 0 non)'],
];

/** Ce dont la plateforme a besoin pour fonctionner, avec ou sans démonstration. Les contenus ne sont créés qu'une fois : l'administration peut ensuite les changer. */
export async function installer(base: Base, demo: boolean) {
  await base.transaction(async (tx) => {
    const [{ n }] = await tx.q<{ n: number }>('SELECT count(*)::int AS n FROM reglages');
    for (const [cle, valeur, libelle] of reglages)
      if (demo || cle !== 'avance_automatique') await tx.q('INSERT INTO reglages (cle, valeur, libelle) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [cle, valeur, libelle]);
    // Textes légaux de départ. Ils ne remplacent que la mention « À RÉDIGER », jamais un texte modifié dans l'administration.
    for (const cle of ['conditions', 'confidentialite']) await tx.q(`INSERT INTO textes VALUES ($1,$2) ON CONFLICT (cle) DO UPDATE SET contenu=$2 WHERE textes.contenu LIKE '[À RÉDIGER%'`, [cle, readFileSync(new URL(`./textes-legaux/${cle}.txt`, import.meta.url), 'utf8').replace(/\r/g, '').trim()]);
    if (n) return;
    for (const [i, nom] of [...new Set(restaurants.map((r) => r.cuisine)), 'Pizzeria', 'Traiteur'].entries()) await tx.q(`INSERT INTO categories VALUES ('restaurant',$1,$2) ON CONFLICT DO NOTHING`, [nom, i]);
    for (const [i, nom] of ['Plats', 'Entrées', 'Boissons', 'Desserts', 'Formules'].entries()) await tx.q(`INSERT INTO categories VALUES ('plat',$1,$2) ON CONFLICT DO NOTHING`, [nom, i]);
    for (const [q, r] of [
      ['Comment suivre ma commande ?', 'Ouvrez l’onglet Commandes, puis votre commande. Chaque étape s’affiche avec son heure.'],
      ['À quoi sert le code à 4 chiffres ?', 'Donnez-le au livreur seulement quand vous avez le repas en main. Il prouve que la livraison est faite.'],
      ['Puis-je annuler ma commande ?', 'Oui, tant que le restaurant n’a pas répondu. Ensuite, contactez l’assistance.'],
      ['Que se passe-t-il si un plat est épuisé ?', 'Le restaurant peut proposer un autre plat. Vous ne payez jamais plus que le plat commandé. Si vous refusez, ce plat est retiré et remboursé.'],
    ]) await tx.q('INSERT INTO questions (question,reponse) VALUES ($1,$2)', [q, r]);
    await tx.q(`INSERT INTO forfaits (nom,prix,description) VALUES ('Pack Standard',NULL,'Prix à décider par ATAABA Expertise') ON CONFLICT DO NOTHING`);
  });
}

/** Restaurants, comptes et commandes fictifs. */
export async function remplir(base: Base, avecActivite = false) {
  await installer(base, true);
  const [{ n }] = await base.q<{ n: number }>('SELECT count(*)::int AS n FROM restaurants');
  if (n) return;
  await base.transaction(async (tx) => {
    await tx.q('INSERT INTO codes_promo (code, pourcentage, premiere_commande) VALUES ($1,$2,true) ON CONFLICT DO NOTHING', ['BIENVENUE', 10]);
    for (const r of restaurants) {
      const [{ id }] = await tx.q<{ id: number }>(
        `INSERT INTO restaurants (nom,cuisine,description,commune,adresse,latitude,longitude,illustration,reservation,avance_reservation,preparation_min,note_somme,note_nombre)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [r.nom, r.cuisine, r.description, r.commune, r.adresse, r.lat, r.lng, r.illus, r.reservation, r.avance, r.prep, r.note[0], r.note[1]]);
      for (let jour = 0; jour < 7; jour++) await tx.q('INSERT INTO horaires VALUES ($1,$2,$3,$4)', [id, jour, r.horaires[0], r.horaires[1]]);
      for (const z of r.zones) await tx.q('INSERT INTO zones_livraison VALUES ($1,$2,$3,$4,$5,$6)', [id, ...z]);
      for (const [nom, description, categorie, prix, prep, illus, allergenes, options, disponible] of r.plats as any) {
        const [plat] = await tx.q<{ id: number }>(
          'INSERT INTO plats (restaurant_id,nom,description,categorie,prix,preparation_min,illustration,allergenes,disponible) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id',
          [id, nom, description, categorie, prix, prep, illus, allergenes, disponible ?? true]);
        for (const [groupe, nomOption, prixOption] of options)
          await tx.q('INSERT INTO options (plat_id,groupe,nom,prix) VALUES ($1,$2,$3,$4)', [plat.id, groupe, nomOption, prixOption]);
      }
    }
  });
  if (avecActivite) await creerActivite(base);
}

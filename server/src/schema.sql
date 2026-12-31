CREATE TABLE IF NOT EXISTS utilisateurs (
  id SERIAL PRIMARY KEY, nom TEXT NOT NULL, telephone TEXT UNIQUE, email TEXT UNIQUE,
  mot_de_passe TEXT NOT NULL, verifie BOOLEAN NOT NULL DEFAULT false,
  supprime BOOLEAN NOT NULL DEFAULT false, cree_le TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS codes_otp (
  telephone TEXT NOT NULL, usage TEXT NOT NULL, empreinte TEXT NOT NULL, essais INT NOT NULL DEFAULT 0,
  expire_le TIMESTAMPTZ NOT NULL, envoye_le TIMESTAMPTZ NOT NULL, PRIMARY KEY (telephone, usage));
CREATE TABLE IF NOT EXISTS sessions (
  empreinte TEXT PRIMARY KEY, utilisateur_id INT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  expire_le TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS adresses (
  id SERIAL PRIMARY KEY, utilisateur_id INT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  libelle TEXT NOT NULL, commune TEXT NOT NULL, repere TEXT NOT NULL, principale BOOLEAN NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS restaurants (
  id SERIAL PRIMARY KEY, nom TEXT NOT NULL, cuisine TEXT NOT NULL, description TEXT NOT NULL, commune TEXT NOT NULL,
  adresse TEXT NOT NULL, latitude DOUBLE PRECISION NOT NULL, longitude DOUBLE PRECISION NOT NULL, illustration TEXT NOT NULL,
  livraison BOOLEAN NOT NULL DEFAULT true, retrait BOOLEAN NOT NULL DEFAULT true, reservation BOOLEAN NOT NULL DEFAULT false,
  avance_reservation INT NOT NULL DEFAULT 0, preparation_min INT NOT NULL DEFAULT 20,
  note_somme INT NOT NULL DEFAULT 0, note_nombre INT NOT NULL DEFAULT 0, actif BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS horaires (
  restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, jour INT NOT NULL CHECK (jour BETWEEN 0 AND 6),
  ouvre INT NOT NULL, ferme INT NOT NULL CHECK (ferme > ouvre AND ferme <= 1440), PRIMARY KEY (restaurant_id, jour));
CREATE TABLE IF NOT EXISTS zones_livraison (
  restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, commune TEXT NOT NULL, frais INT NOT NULL,
  minimum INT NOT NULL, delai_min INT NOT NULL, delai_max INT NOT NULL, PRIMARY KEY (restaurant_id, commune));
CREATE TABLE IF NOT EXISTS plats (
  id SERIAL PRIMARY KEY, restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, nom TEXT NOT NULL,
  description TEXT NOT NULL, categorie TEXT NOT NULL, prix INT NOT NULL CHECK (prix >= 0), preparation_min INT NOT NULL,
  illustration TEXT NOT NULL, allergenes TEXT NOT NULL DEFAULT '', disponible BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS options (
  id SERIAL PRIMARY KEY, plat_id INT NOT NULL REFERENCES plats(id) ON DELETE CASCADE,
  groupe TEXT NOT NULL CHECK (groupe IN ('portion','supplement','retirer')), nom TEXT NOT NULL, prix INT NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS favoris (
  utilisateur_id INT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, PRIMARY KEY (utilisateur_id, restaurant_id));
CREATE TABLE IF NOT EXISTS codes_promo (
  code TEXT PRIMARY KEY, pourcentage INT NOT NULL CHECK (pourcentage BETWEEN 1 AND 100),
  premiere_commande BOOLEAN NOT NULL DEFAULT false, actif BOOLEAN NOT NULL DEFAULT true);
CREATE SEQUENCE IF NOT EXISTS numero_commande START 1043;
CREATE TABLE IF NOT EXISTS commandes (
  id SERIAL PRIMARY KEY, numero TEXT NOT NULL UNIQUE, cle TEXT NOT NULL, utilisateur_id INT NOT NULL REFERENCES utilisateurs(id),
  restaurant_id INT NOT NULL REFERENCES restaurants(id), mode TEXT NOT NULL CHECK (mode IN ('livraison','retrait')),
  statut TEXT NOT NULL, adresse TEXT, commune TEXT, creneau TIMESTAMPTZ, sous_total INT NOT NULL, reduction INT NOT NULL,
  frais_livraison INT NOT NULL, total INT NOT NULL, code_promo TEXT, moyen_paiement TEXT NOT NULL, statut_paiement TEXT NOT NULL,
  code_remise TEXT NOT NULL, motif TEXT, livreur TEXT, arrivee_prevue TIMESTAMPTZ NOT NULL,
  cree_le TIMESTAMPTZ NOT NULL, UNIQUE (utilisateur_id, cle));
CREATE TABLE IF NOT EXISTS lignes_commande (
  id SERIAL PRIMARY KEY, commande_id INT NOT NULL REFERENCES commandes(id) ON DELETE CASCADE, plat_id INT NOT NULL REFERENCES plats(id),
  nom TEXT NOT NULL, options TEXT NOT NULL, option_ids INT[] NOT NULL, remarque TEXT NOT NULL DEFAULT '',
  prix_unitaire INT NOT NULL, quantite INT NOT NULL CHECK (quantite > 0));
CREATE TABLE IF NOT EXISTS evenements_commande (
  id SERIAL PRIMARY KEY, commande_id INT NOT NULL REFERENCES commandes(id) ON DELETE CASCADE, statut TEXT NOT NULL,
  auteur TEXT NOT NULL, survenu_le TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS avis (
  commande_id INT PRIMARY KEY REFERENCES commandes(id) ON DELETE CASCADE, restaurant_id INT NOT NULL REFERENCES restaurants(id),
  repas INT NOT NULL CHECK (repas BETWEEN 1 AND 5), service INT NOT NULL CHECK (service BETWEEN 1 AND 5),
  commentaire TEXT NOT NULL DEFAULT '', modere BOOLEAN NOT NULL DEFAULT false, cree_le TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE SEQUENCE IF NOT EXISTS numero_reservation START 2048;
CREATE TABLE IF NOT EXISTS reservations (
  id SERIAL PRIMARY KEY, numero TEXT NOT NULL UNIQUE, cle TEXT NOT NULL, utilisateur_id INT NOT NULL REFERENCES utilisateurs(id),
  restaurant_id INT NOT NULL REFERENCES restaurants(id), prevue_le TIMESTAMPTZ NOT NULL, personnes INT NOT NULL,
  espace TEXT NOT NULL, demande TEXT NOT NULL DEFAULT '', avance INT NOT NULL, moyen_paiement TEXT,
  statut TEXT NOT NULL, statut_paiement TEXT NOT NULL, cree_le TIMESTAMPTZ NOT NULL, UNIQUE (utilisateur_id, cle));
CREATE TABLE IF NOT EXISTS reclamations (
  id SERIAL PRIMARY KEY, utilisateur_id INT NOT NULL REFERENCES utilisateurs(id), commande_id INT REFERENCES commandes(id),
  motif TEXT NOT NULL, message TEXT NOT NULL, statut TEXT NOT NULL DEFAULT 'Reçue', cree_le TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS reglages (cle TEXT PRIMARY KEY, valeur INT, libelle TEXT NOT NULL, valide BOOLEAN NOT NULL DEFAULT false);

-- Espaces restaurant, livreur et administration
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS statut TEXT NOT NULL DEFAULT 'valide';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS telephone TEXT NOT NULL DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS message TEXT NOT NULL DEFAULT '';
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS ouvert BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE plats ADD COLUMN IF NOT EXISTS supprime BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS comptes_pro (
  id SERIAL PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('restaurant','livreur','admin')), nom TEXT NOT NULL, telephone TEXT NOT NULL,
  mot_de_passe TEXT NOT NULL, restaurant_id INT REFERENCES restaurants(id), fonction TEXT NOT NULL, actif BOOLEAN NOT NULL DEFAULT true,
  cree_le TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (role, telephone));
CREATE TABLE IF NOT EXISTS sessions_pro (
  empreinte TEXT PRIMARY KEY, compte_id INT NOT NULL REFERENCES comptes_pro(id) ON DELETE CASCADE, expire_le TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS livreurs (
  compte_id INT PRIMARY KEY REFERENCES comptes_pro(id) ON DELETE CASCADE, statut TEXT NOT NULL DEFAULT 'en_attente', message TEXT NOT NULL DEFAULT '',
  moyen TEXT NOT NULL, urgence TEXT NOT NULL DEFAULT '', versement TEXT NOT NULL DEFAULT 'Wave', disponible BOOLEAN NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS livreur_zones (
  livreur_id INT NOT NULL REFERENCES livreurs(compte_id) ON DELETE CASCADE, commune TEXT NOT NULL, principale BOOLEAN NOT NULL DEFAULT false, PRIMARY KEY (livreur_id, commune));
CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, type TEXT NOT NULL, contenu BYTEA NOT NULL, prive BOOLEAN NOT NULL, compte_id INT NOT NULL REFERENCES comptes_pro(id));
CREATE TABLE IF NOT EXISTS documents (
  compte_id INT NOT NULL REFERENCES comptes_pro(id) ON DELETE CASCADE, nature TEXT NOT NULL, image_id TEXT NOT NULL REFERENCES images(id), PRIMARY KEY (compte_id, nature));
CREATE TABLE IF NOT EXISTS zones_service (commune TEXT PRIMARY KEY, prime INT NOT NULL DEFAULT 0, suspendue BOOLEAN NOT NULL DEFAULT false, renfort_jusqua TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS versements (
  id SERIAL PRIMARY KEY, restaurant_id INT NOT NULL REFERENCES restaurants(id), montant INT NOT NULL, commission INT NOT NULL, retenues INT NOT NULL, nombre INT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'a_confirmer', prepare_par INT NOT NULL REFERENCES comptes_pro(id), confirme_par INT REFERENCES comptes_pro(id), cree_le TIMESTAMPTZ NOT NULL);
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS livreur_id INT REFERENCES livreurs(compte_id);
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS gain_livreur INT NOT NULL DEFAULT 0;
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS commission INT NOT NULL DEFAULT 0;
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS essais_code INT NOT NULL DEFAULT 0;
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS versement_id INT REFERENCES versements(id);
CREATE TABLE IF NOT EXISTS refus_mission (commande_id INT NOT NULL REFERENCES commandes(id) ON DELETE CASCADE, livreur_id INT NOT NULL REFERENCES livreurs(compte_id) ON DELETE CASCADE, PRIMARY KEY (commande_id, livreur_id));
CREATE TABLE IF NOT EXISTS reversements (
  id SERIAL PRIMARY KEY, livreur_id INT NOT NULL REFERENCES livreurs(compte_id), montant INT NOT NULL CHECK (montant > 0), moyen TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'declare', confirme_par INT REFERENCES comptes_pro(id), cree_le TIMESTAMPTZ NOT NULL);
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS auteur TEXT NOT NULL DEFAULT 'client';
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS responsable INT REFERENCES comptes_pro(id);
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS decision TEXT;
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS montant INT NOT NULL DEFAULT 0;
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS a_charge TEXT;
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS clos_le TIMESTAMPTZ;
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS versement_id INT REFERENCES versements(id);
ALTER TABLE avis ADD COLUMN IF NOT EXISTS rejete BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS annonces (id SERIAL PRIMARY KEY, destinataires TEXT NOT NULL, commune TEXT, titre TEXT NOT NULL, message TEXT NOT NULL, cree_le TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS journal (id SERIAL PRIMARY KEY, acteur TEXT NOT NULL, restaurant_id INT, action TEXT NOT NULL, objet TEXT NOT NULL, survenu_le TIMESTAMPTZ NOT NULL);

-- Remplacement de plat, jours de vente, fermetures, tables et réservations saisies par le restaurant
ALTER TABLE plats ADD COLUMN IF NOT EXISTS jours INT[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}';
CREATE TABLE IF NOT EXISTS fermetures (restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, jour TEXT NOT NULL, motif TEXT NOT NULL DEFAULT '', PRIMARY KEY (restaurant_id, jour));
CREATE TABLE IF NOT EXISTS blocages (id SERIAL PRIMARY KEY, restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, debut TIMESTAMPTZ NOT NULL, fin TIMESTAMPTZ NOT NULL CHECK (fin > debut), motif TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS tables_salle (id SERIAL PRIMARY KEY, restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, nom TEXT NOT NULL, places INT NOT NULL CHECK (places > 0), espace TEXT NOT NULL, UNIQUE (restaurant_id, nom));
ALTER TABLE reservations ALTER COLUMN utilisateur_id DROP NOT NULL;
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS client TEXT;
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS telephone_client TEXT;
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS proposition TIMESTAMPTZ;
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS table_id INT REFERENCES tables_salle(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS remplacements (
  id SERIAL PRIMARY KEY, commande_id INT NOT NULL REFERENCES commandes(id) ON DELETE CASCADE, ligne_id INT NOT NULL, ancien TEXT NOT NULL, plat_id INT NOT NULL REFERENCES plats(id),
  nom TEXT NOT NULL, prix INT NOT NULL, statut TEXT NOT NULL DEFAULT 'propose', cree_le TIMESTAMPTZ NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS un_remplacement ON remplacements (commande_id) WHERE statut='propose';
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS rembourse_partiel INT NOT NULL DEFAULT 0;

-- Preuves, position, horaires et gains des livreurs
ALTER TABLE images ALTER COLUMN compte_id DROP NOT NULL;
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS preuve TEXT;
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS preuve_image TEXT REFERENCES images(id);
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS lieu_image TEXT REFERENCES images(id);
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE adresses ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE adresses ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE reclamations ADD COLUMN IF NOT EXISTS image_id TEXT REFERENCES images(id);
ALTER TABLE livreurs ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE livreurs ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE livreurs ADD COLUMN IF NOT EXISTS position_le TIMESTAMPTZ;
ALTER TABLE livreurs ADD COLUMN IF NOT EXISTS rayon_km INT;
ALTER TABLE livreurs ADD COLUMN IF NOT EXISTS debut INT NOT NULL DEFAULT 0;
ALTER TABLE livreurs ADD COLUMN IF NOT EXISTS fin INT NOT NULL DEFAULT 1440;
ALTER TABLE livreurs ADD COLUMN IF NOT EXISTS jours INT[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}';
CREATE TABLE IF NOT EXISTS versements_livreurs (
  id SERIAL PRIMARY KEY, livreur_id INT NOT NULL REFERENCES livreurs(compte_id), montant INT NOT NULL, nombre INT NOT NULL, statut TEXT NOT NULL DEFAULT 'a_confirmer',
  prepare_par INT NOT NULL REFERENCES comptes_pro(id), confirme_par INT REFERENCES comptes_pro(id), cree_le TIMESTAMPTZ NOT NULL);
ALTER TABLE commandes ADD COLUMN IF NOT EXISTS versement_livreur_id INT REFERENCES versements_livreurs(id);

-- Comptes professionnels : téléphone vérifié, double connexion, plusieurs adresses
ALTER TABLE comptes_pro ADD COLUMN IF NOT EXISTS verifie BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE comptes_pro ADD COLUMN IF NOT EXISTS double_secret TEXT;
ALTER TABLE comptes_pro ADD COLUMN IF NOT EXISTS double_actif BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE comptes_pro ADD COLUMN IF NOT EXISTS double_dernier BIGINT NOT NULL DEFAULT 0;
ALTER TABLE comptes_pro ADD COLUMN IF NOT EXISTS double_essais INT NOT NULL DEFAULT 0;
ALTER TABLE comptes_pro ADD COLUMN IF NOT EXISTS double_bloque TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS acces_restaurants (compte_id INT NOT NULL REFERENCES comptes_pro(id) ON DELETE CASCADE, restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, PRIMARY KEY (compte_id, restaurant_id));
CREATE TABLE IF NOT EXISTS documents_restaurant (restaurant_id INT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE, nature TEXT NOT NULL, image_id TEXT NOT NULL REFERENCES images(id), PRIMARY KEY (restaurant_id, nature));

-- Contenus et abonnements
CREATE TABLE IF NOT EXISTS bannieres (
  id SERIAL PRIMARY KEY, titre TEXT NOT NULL, texte TEXT NOT NULL DEFAULT '', image TEXT NOT NULL, restaurant_id INT REFERENCES restaurants(id) ON DELETE CASCADE, sponsorise BOOLEAN NOT NULL DEFAULT false,
  commune TEXT, debut TEXT NOT NULL, fin TEXT NOT NULL, actif BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS categories (genre TEXT NOT NULL CHECK (genre IN ('restaurant','plat')), nom TEXT NOT NULL, ordre INT NOT NULL DEFAULT 0, PRIMARY KEY (genre, nom));
CREATE TABLE IF NOT EXISTS questions (id SERIAL PRIMARY KEY, question TEXT NOT NULL, reponse TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS textes (cle TEXT PRIMARY KEY, contenu TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS forfaits (id SERIAL PRIMARY KEY, nom TEXT NOT NULL UNIQUE, prix INT, description TEXT NOT NULL DEFAULT '');
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS forfait_id INT REFERENCES forfaits(id);
CREATE TABLE IF NOT EXISTS factures (
  id SERIAL PRIMARY KEY, restaurant_id INT NOT NULL REFERENCES restaurants(id), forfait TEXT NOT NULL, montant INT NOT NULL, mois TEXT NOT NULL, statut TEXT NOT NULL DEFAULT 'due', UNIQUE (restaurant_id, mois));

-- Suspension d'un client, distincte de la vérification du téléphone
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS suspendu BOOLEAN NOT NULL DEFAULT false;
-- Avant, suspendre remettait « verifie » à false. Un client qui a déjà servi son compte a forcément été vérifié.
UPDATE utilisateurs u SET suspendu=true, verifie=true WHERE NOT verifie AND NOT supprime AND (EXISTS (SELECT 1 FROM commandes WHERE utilisateur_id=u.id) OR EXISTS (SELECT 1 FROM reservations WHERE utilisateur_id=u.id) OR EXISTS (SELECT 1 FROM adresses WHERE utilisateur_id=u.id));

-- Avances de réservation comprises dans les versements aux restaurants
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS versement_id INT REFERENCES versements(id);
ALTER TABLE versements ADD COLUMN IF NOT EXISTS avances INT NOT NULL DEFAULT 0;

-- Paiements en ligne (DEXPAY). La commande ou la réservation n'est créée qu'une fois l'argent reçu, à partir de « contenu ».
CREATE TABLE IF NOT EXISTS paiements (
  reference TEXT PRIMARY KEY, utilisateur_id INT NOT NULL REFERENCES utilisateurs(id), nature TEXT NOT NULL CHECK (nature IN ('commande','reservation')), cle TEXT NOT NULL,
  montant INT NOT NULL CHECK (montant > 0), moyen TEXT NOT NULL, contenu JSONB NOT NULL, statut TEXT NOT NULL CHECK (statut IN ('en_attente','paye','echoue')), adresse TEXT, motif TEXT,
  commande_id INT REFERENCES commandes(id), reservation_id INT REFERENCES reservations(id), expire_le TIMESTAMPTZ NOT NULL, paye_le TIMESTAMPTZ, cree_le TIMESTAMPTZ NOT NULL);
CREATE INDEX IF NOT EXISTS paiements_client ON paiements (utilisateur_id, nature, cle);
CREATE TABLE IF NOT EXISTS remboursements_faits (
  id SERIAL PRIMARY KEY, reference TEXT NOT NULL REFERENCES paiements(reference), montant INT NOT NULL CHECK (montant > 0), note TEXT NOT NULL,
  fait_par INT NOT NULL REFERENCES comptes_pro(id), fait_le TIMESTAMPTZ NOT NULL);

-- Codes d'inscription envoyés par e-mail
ALTER TABLE comptes_pro ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE codes_otp ADD COLUMN IF NOT EXISTS email TEXT;

-- Logo du restaurant : adresse d’une image publique
ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS logo TEXT;

/** 14 régions, 46 départements, 558 communes. Source : vie-publique.sn (décembre 2026). */
export const REGIONS: Record<string, Record<string, string[]>> = {
  "Dakar": {
    "Dakar": ["Biscuiterie", "Cambérène", "Dakar", "Dakar-Plateau", "Dieuppeul-Derklé", "Fann-Point E-Amitié", "Gorée", "Grand Dakar", "Grand Yoff", "Gueule Tapée-Fass-Colobane", "Hann-Bel Air", "HLM", "Médina", "Mermoz-Sacré-Cœur", "Ngor", "Ouakam", "Parcelles Assainies", "Patte d'Oie", "Sicap-Liberté", "Yoff"],
    "Guédiawaye": ["Golf Sud", "Guédiawaye", "Médina Gounass (Guédiawaye)", "Ndiarème Limamoulaye", "Sam Notaire", "Wakhinane Nimzatt"],
    "Keur Massar": ["Jaxaay-Parcelles", "Keur Massar Nord", "Keur Massar Sud", "Malika", "Yeumbeul Nord", "Yeumbeul Sud"],
    "Pikine": ["Dalifort", "Diamagueune-Sicap Mbao", "Djidah Thiaroye Kao", "Guinaw Rail Nord", "Guinaw Rail Sud", "Mbao", "Pikine", "Pikine Est", "Pikine Nord", "Pikine Ouest", "Thiaroye Gare", "Thiaroye sur Mer", "Tivaouane-Diacksao"],
    "Rufisque": ["Bambilor", "Bargny", "Diamniadio", "Rufisque", "Rufisque Est", "Rufisque Nord", "Rufisque Ouest", "Sangalkam", "Sébikotane", "Sendou", "Tivaouane Peulh-Niagha", "Yenne"],
  },
  "Diourbel": {
    "Bambey": ["Baba Garage", "Bambey", "Dinguiraye (Bambey)", "Gawane", "Keur Samba Kane", "Lambaye", "Ndangalma", "Ndondol", "Ngogom", "Ngoye", "Réfane", "Thiakhar"],
    "Diourbel": ["Diourbel", "Gade Escale", "Keur Ngalgou", "Ndankh Sène", "Ndindy", "Ndoulo", "Ngohe", "Pattar", "Taïba Moutoupha", "Tocky Gare", "Touba Lappé", "Touré Mbondé"],
    "Mbacké": ["Dalla Ngabou", "Darou Nahim", "Darou Salam Typ", "Dendèye Gouy Gui", "Kael", "Madina", "Mbacké", "Missirah (Mbacké)", "Ndioumane", "Nghaye", "Sadio", "Taïba Thièkène", "Taïf", "Touba Fall", "Touba Mboul", "Touba Mosquée"],
  },
  "Fatick": {
    "Fatick": ["Diakhao", "Diaoulé", "Diarrère", "Dioffior", "Diouroup", "Djilasse", "Fatick", "Fimela", "Loul Sessène", "Mbéllacadiao", "Ndiop", "Ngayokheme", "Niakhar", "Palmarin Facao", "Patar", "Tattaguine", "Thiaré Ndialgui"],
    "Foundiougne": ["Bassoul", "Diagane Barka", "Dionewar", "Diossong", "Djilor", "Djirnda", "Foundiougne", "Karang Poste", "Keur Saloum Diané", "Keur Samba Guèye", "Mbam", "Niassène", "Nioro Alassane Tall", "Passy", "Sokone", "Soum", "Toubacouta"],
    "Gossas": ["Colobane", "Gossas", "Mbar", "Ndiene Lagane", "Ouadiour", "Patar Lia"],
  },
  "Kaffrine": {
    "Birkelane": ["Birkelane", "Diamal", "Keur Mboucki", "Mabo", "Mbeuleup", "Ndiognick", "Ségré Gatta", "Touba Mbella"],
    "Kaffrine": ["Boulel", "Diamagadio", "Diokoul Belbouck", "Gniby", "Kaffrine", "Kahi", "Kathiotte", "Médinatoul Salam 2", "Nganda"],
    "Koungheul": ["Fass Thièkène", "Ida Mouride", "Koungheul", "Lour Escale", "Maka Yop", "Missirah Wadène", "Ngainthe Pathé", "Ribot Escale", "Saly Escale"],
    "Malem Hoddar": ["Darou Miname", "Dianké Souf", "Khelcom", "Malem Hoddar", "Ndiobène Samba Lamo", "Ndioum Ngainth", "Sagna"],
  },
  "Kaolack": {
    "Guinguinéo": ["Dara Mboss", "Fass", "Gagnick", "Guinguinéo", "Khelcom-Birane", "Mbadakhoune", "Mboss", "Ndiago", "Ngathie Naoudé", "Nguélou", "Ourour", "Panal Ouolof"],
    "Kaolack": ["Dya", "Gandiaye", "Kahone", "Kaolack", "Keur Baka", "Keur Socé", "Latmingué", "Ndiaffate", "Ndiébel", "Ndiédieng", "Ndoffane", "Sibassor", "Thiaré", "Thiomby"],
    "Nioro du Rip": ["Dabaly", "Darou Salam", "Gainthe Kaye", "Kayemor", "Keur Maba Diakhou", "Keur Madiabel", "Keur Madongo", "Médina Sabakh", "Ndramé Escale", "Ngayene", "Nioro du Rip", "Paos Koto", "Porokhane", "Taïba Niassène", "Wack Ngouna"],
  },
  "Kédougou": {
    "Kédougou": ["Bandafassi", "Dimboli", "Dindéfélo", "Fongolimbi", "Kédougou", "Ninéfécha", "Tomboroncoto"],
    "Salémata": ["Dakatély", "Dar Salam", "Ethiolo", "Kévoye", "Oubadji", "Salémata"],
    "Saraya": ["Bembou", "Khossanto", "Médina Baffé", "Missirah Sirimana", "Sabodala", "Saraya"],
  },
  "Kolda": {
    "Kolda": ["Bagadadji", "Coumbacara", "Dabo", "Dialambéré", "Dioulacolon", "Guiro Yéro Bocar", "Kolda", "Mampatim", "Médina Chérif", "Médina El Hadj", "Salikégné", "Saré Bidji", "Saré Yoba Diéga", "Tankanto Escale", "Thiétty"],
    "Médina Yoro Foulah": ["Badion", "Bignarabé", "Bourouco", "Dinguiraye (Médina Yoro Foulah)", "Fafacourou", "Kéréwane", "Koulinto", "Médina Yoro Foulah", "Ndorna", "Niaming", "Pata"],
    "Vélingara": ["Bonconto", "Diaobé-Kabendou", "Kandia", "Kandiaye", "Kounkané", "Linkering", "Médina Gounass (Vélingara)", "Némataba", "Ouassadou", "Pakour", "Paroumba", "Saré Coly Sallé", "Sinthiang Koundara", "Vélingara"],
  },
  "Louga": {
    "Kébémer": ["Bandègne Ouolof", "Darou Marnane", "Darou Mousty", "Diokoul Diawrigne", "Guéoul", "Kab Gaye", "Kanène Ndiob", "Kébémer", "Loro", "Mbacké Cajor", "Mbadiane", "Ndande", "Ndoyène", "Ngourane Ouolof", "Sagatta Gueth", "Sam Yabal", "Thieppe", "Thiolom Fall", "Touba Mérina"],
    "Linguère": ["Affé Djiolof", "Barkédji", "Boulal", "Dahra", "Dealy", "Dodji", "Gassane", "Kamb", "Labgar", "Linguère", "Mbeuleukhé", "Mboula", "Ouarkhokh", "Sagatta Djolof", "Téssékéré Forage", "Thiamène Passe", "Thiarny", "Thiel", "Yang-Yang"],
    "Louga": ["Coki", "Gande", "Guet Ardo", "Kéle Guèye", "Keur Momar Sarr", "Léona", "Louga", "Mbédiene", "Ndiagne", "Nguer Malal", "Ngueune Sarr", "Nguidilé", "Niomré", "Pété Ouarack", "Sakal", "Syer", "Thiamène"],
  },
  "Matam": {
    "Kanel": ["Aouré", "Bokiladji", "Dembancané", "Hamady Hounaré", "Kanel", "Ndendory", "Odobéré", "Orkadiéré", "Ouaoundé", "Semmé", "Sinthiou Bamambé Banadji", "Wouro Sidy"],
    "Matam": ["Agnam Civol", "Bokidiawé", "Dabia", "Matam", "Nabadji Civol", "Nguidjilone", "Ogo", "Oréfondé", "Ourossogui", "Thilogne"],
    "Ranérou Ferlo": ["Lougré Thioly", "Oudalaye", "Ranérou", "Vélingara (Ranérou Ferlo)"],
  },
  "Saint-Louis": {
    "Dagana": ["Bokhol", "Dagana", "Diama", "Gaé", "Mbane", "Ndombo Sandjiry", "Ngnith", "Richard Toll", "Ronkh", "Ross-Béthio", "Rosso"],
    "Podor": ["Aéré Lao", "Bodé Lao", "Boké Dialloubé", "Démette", "Dodel", "Doumga Lao", "Fanaye", "Galoya Toucouleur", "Gamadji Saré", "Golléré", "Guédé Chantier", "Guédé Village", "Madina Diathbé", "Mbolo Birane", "Mboumba", "Méry", "Ndiayene Peindao", "Ndioum", "Niandane", "Pété", "Podor", "Walaldé"],
    "Saint-Louis": ["Fass Ngom", "Gandon", "Mpal", "Ndiébène Gandiole", "Saint-Louis"],
  },
  "Sédhiou": {
    "Bounkiling": ["Boghal", "Bona", "Bounkiling", "Diacounda", "Diambati", "Diaroumé", "Djinany", "Faoune", "Inor", "Kandion Mangana", "Madina Wandifa", "Ndiamacouta", "Ndiamalathiel", "Tankon"],
    "Goudomp": ["Baghère", "Diattacounda", "Diouboudou", "Djibanar", "Goudomp", "Kaour", "Karantaba", "Kolibantang", "Mangaroungou Santo", "Niagha", "Samine", "Simbandi Balante", "Simbandi Brassou", "Tanaff", "Yarang Balante"],
    "Sédhiou": ["Bambaly", "Bémet Bidjini", "Diannah Ba", "Diannah Malary", "Diendé", "Djibabouya", "Djiredji", "Koussy", "Marsassoum", "Oudoucar", "Sakar", "Sama Kanta Peulh", "San Samba", "Sédhiou"],
  },
  "Tambacounda": {
    "Bakel": ["Bakel", "Ballou", "Bélé", "Diawara", "Gabou", "Gathiary", "Kidira", "Madina Foulbé", "Moudery", "Sadatou", "Sinthiou Fissa", "Toumboura"],
    "Goudiry": ["Bala", "Bani Israel", "Boutoucoufara", "Boynguel Bamba", "Dianké Makha", "Dougué", "Goudiry", "Goumbayel", "Koar", "Komoti", "Kothiary", "Koulor", "Koussan", "Sinthiou Bocar Aly", "Sinthiou Mamadou Boubou"],
    "Koumpentoum": ["Bamba Thialène", "Kahène", "Koumpentoum", "Kouthia Guaydi", "Kouthiaba Wolof", "Malem Niani", "Méréto", "Ndame", "Pass Koto", "Payar"],
    "Tambacounda": ["Dialacoto", "Koussanar", "Makacolibantang", "Missirah (Tambacounda)", "Ndoga Babacar", "Néttéboulou", "Niani Toucouleur", "Sinthiou Malème", "Tambacounda"],
  },
  "Thiès": {
    "Mbour": ["Diass", "Fissel", "Joal-Fadiouth", "Malicounda", "Mbour", "Ndiaganiao", "Ngaparou", "Nguekhokh", "Nguéniène", "Popenguine", "Saly Portudal", "Sandiara", "Sessène", "Sindia", "Somone", "Thiadiaye"],
    "Thiès": ["Diender", "Fandène", "Kayar", "Keur Moussa", "Khombole", "Ndiéyène Sirakh", "Ngoudiane", "Notto", "Pout", "Tassète", "Thiénaba", "Thiès", "Thiès Est", "Thiès Nord", "Thiès Ouest", "Touba Toul"],
    "Tivaouane": ["Chérif Lo", "Darou Khoudoss", "Koul", "Mbayène", "Mboro", "Mékhé", "Méouane", "Mérina Dakhar", "Mont Rolland", "Ngandiouf", "Niakhène", "Notto Gouye Diama", "Pambal", "Pékèsse", "Pire Goureye", "Taïba Ndiaye", "Thilmakha", "Tivaouane"],
  },
  "Ziguinchor": {
    "Bignona": ["Balinghore", "Bignona", "Coubalan", "Diégoune", "Diouloulou", "Djibidione", "Djinaky", "Kafountine", "Kartiack", "Kataba 1", "Mangagoulack", "Mlomp (Bignona)", "Niamone", "Oulampane", "Ouonck", "Sindian", "Suelle", "Tenghori", "Thionck-Essyl"],
    "Oussouye": ["Diembéring", "Mlomp (Oussouye)", "Oukout", "Oussouye", "Santhiaba Manjack"],
    "Ziguinchor": ["Adéane", "Boutoupa Camaracounda", "Enampore", "Niaguis", "Niassia", "Ziguinchor"],
  },
};

/** Une grande ville réunit plusieurs communes : la choisir les cherche toutes. */
export const VILLES: Record<string, string[]> = {
  "Dakar": ["Biscuiterie", "Cambérène", "Dakar-Plateau", "Dieuppeul-Derklé", "Fann-Point E-Amitié", "Gorée", "Grand Dakar", "Grand Yoff", "Gueule Tapée-Fass-Colobane", "Hann-Bel Air", "HLM", "Médina", "Mermoz-Sacré-Cœur", "Ngor", "Ouakam", "Parcelles Assainies", "Patte d'Oie", "Sicap-Liberté", "Yoff"],
  "Guédiawaye": ["Golf Sud", "Médina Gounass (Guédiawaye)", "Ndiarème Limamoulaye", "Sam Notaire", "Wakhinane Nimzatt"],
  "Pikine": ["Dalifort", "Diamagueune-Sicap Mbao", "Djidah Thiaroye Kao", "Guinaw Rail Nord", "Guinaw Rail Sud", "Mbao", "Pikine Est", "Pikine Nord", "Pikine Ouest", "Thiaroye Gare", "Thiaroye sur Mer", "Tivaouane-Diacksao"],
  "Rufisque": ["Rufisque Est", "Rufisque Nord", "Rufisque Ouest"],
  "Thiès": ["Thiès Est", "Thiès Nord", "Thiès Ouest"],
};

/** Centres des chefs-lieux et des principales villes. */
export const CENTRES: Record<string, [number, number]> = {
  "Bakel": [14.905, -12.4568], "Bambey": [14.7, -16.45], "Bignona": [12.8097, -16.23], "Birkelane": [14.15, -15.75],
  "Bounkiling": [13.05, -15.7], "Dagana": [16.5165, -15.5068], "Dakar": [14.6937, -17.4441], "Diourbel": [14.655, -16.2314],
  "Fatick": [14.3393, -16.4104], "Foundiougne": [14.1333, -16.4667], "Gossas": [14.5, -16.0667], "Goudiry": [14.183, -12.717],
  "Goudomp": [12.5778, -15.8722], "Guédiawaye": [14.7724, -17.3884], "Guinguinéo": [14.2664, -15.9444], "Kaffrine": [14.1014, -15.5432],
  "Kanel": [15.483, -13.17], "Kaolack": [14.1389, -16.0764], "Kébémer": [15.3667, -16.4333], "Kédougou": [12.5556, -12.1807],
  "Keur Massar": [14.7864, -17.312], "Kolda": [12.8833, -14.95], "Koumpentoum": [13.983, -14.567], "Koungheul": [13.9667, -14.8053],
  "Linguère": [15.3954, -15.1153], "Louga": [15.6167, -16.2167], "Malem Hoddar": [14.0883, -15.2944], "Matam": [15.6559, -13.2554],
  "Mbacké": [14.7971, -15.9067], "Mbour": [14.4117, -16.9658], "Médina Yoro Foulah": [13.3, -14.7167], "Nioro du Rip": [13.75, -15.8],
  "Oussouye": [12.4886, -16.5449], "Pikine": [14.75, -17.4], "Podor": [16.67, -14.95], "Ranérou Ferlo": [15.3, -13.9667],
  "Rufisque": [14.7167, -17.2667], "Saint-Louis": [16.0333, -16.5], "Salémata": [12.633, -12.817], "Saraya": [12.83, -11.75],
  "Sédhiou": [12.7081, -15.5569], "Tambacounda": [13.7689, -13.6672], "Thiès": [14.7906, -16.9247], "Tivaouane": [14.95, -16.817],
  "Vélingara": [13.15, -14.1167], "Ziguinchor": [12.5611, -16.2833], "Diamniadio": [14.7203, -17.1825], "Saly Portudal": [14.4411, -17.0148],
  "Somone": [14.4857, -17.0756], "Richard Toll": [16.45, -15.683], "Touba Mosquée": [14.8667, -15.8667], "Joal-Fadiouth": [14.17, -16.83],
  "Popenguine": [14.5575, -17.1139], "Kafountine": [12.9333, -16.7333], "Kayar": [14.9089, -17.1241],
};

const PLACES = new Map(Object.entries(REGIONS).flatMap(([region, d]) => Object.entries(d).flatMap(([departement, l]) => l.map((c) => [c, { region, departement }] as const))));
export const placeDe = (commune: string) => PLACES.get(commune);
export const centreDe = (commune: string) => CENTRES[commune] ?? CENTRES[placeDe(commune)?.departement ?? 'Dakar'];
export const communesDe = (ville: string) => [ville, ...(VILLES[ville] ?? [])];

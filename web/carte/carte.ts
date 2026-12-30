import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import 'leaflet/dist/leaflet.css';
import './carte.css';
import L from 'leaflet';

/**
 * Carte unique, affichée dans les quatre espaces : iframe sur le web, WebView sur téléphone.
 * Reçoit { points, choisir, centre } et renvoie { type: 'pret' | 'choix' | 'position' }.
 */
interface Point { id: string; latitude: number; longitude: number; genre: 'restaurant' | 'client' | 'livreur'; titre?: string; image?: string; choisi?: boolean }
interface Demande { points: Point[]; choisir?: boolean; bas?: number; centre?: { latitude: number; longitude: number } }
const TRACES = { restaurant: 'M6 3v7a2 2 0 0 0 4 0V3M8 12v9M17 3c-3 2-3 8 0 9v9', client: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', livreur: 'M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 17h6l2-9h-3M3 13c1-3 6-3 8 0l2 4M4 9h6' };
const DAKAR: L.LatLngTuple = [14.7167, -17.4677], telephone = (window as any).ReactNativeWebView, note = document.getElementById('message')!;
const envoyer = (m: object) => (telephone ? telephone.postMessage(JSON.stringify(m)) : window.parent.postMessage({ source: 'carte-teranga', ...m }, '*'));

const carte = L.map('carte', { zoomControl: false, zoomSnap: 0.5, scrollWheelZoom: window.parent === window }).setView(DAKAR, 13);
L.control.zoom({ position: 'topright', zoomInTitle: 'Agrandir', zoomOutTitle: 'Réduire' }).addTo(carte);
carte.attributionControl.setPrefix(false);

fetch('/api/sante').then((r) => r.json()).then(({ carte: fond }) => {
  let recus = 0, erreurs = 0;
  const horsLigne = (oui: boolean) => { document.body.classList.toggle('hors-ligne', oui); note.hidden = !oui; note.textContent = oui ? 'Carte indisponible sans Internet. Les positions restent justes entre elles.' : ''; };
  L.tileLayer(fond.url, { maxZoom: 19, attribution: fond.mention })
    .on('tileload', () => { recus++; if (erreurs) { erreurs = 0; horsLigne(false); } })
    .on('tileerror', () => { if (++erreurs >= 3 && !recus) horsLigne(true); })
    .on('loading', () => { recus = 0; }).addTo(carte);
});

const reperes = new Map<string, { marque: L.Marker; aspect: string }>();
let cadre = '', depose: L.Marker | null = null, choisir = false;
function icone(p: Point) {
  const e = document.createElement('div'), rond = document.createElement('i'); e.className = `repere ${p.genre}${p.image ? ' photo' : ''}${p.choisi ? ' choisi' : ''}`;
  if (p.image?.startsWith('/')) { const im = new Image(); im.src = p.image; im.alt = ''; rond.append(im); } else rond.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="${TRACES[p.genre]}"/></svg>`;
  e.append(rond);
  if (p.titre) { const t = document.createElement('b'); t.textContent = p.titre; e.append(t); } // textContent : un nom ne peut pas injecter de code.
  return L.divIcon({ html: e, className: '', iconSize: [160, 64], iconAnchor: [80, 23] });
}
function deposer(c: L.LatLngExpression, prevenir: boolean, genre: Point['genre'] = 'client') {
  if (!depose) { depose = L.marker(c, { draggable: true, autoPan: true, icon: icone({ id: '', latitude: 0, longitude: 0, genre, titre: 'Glissez pour ajuster' }) }).addTo(carte); depose.on('dragend', () => signaler()); } else depose.setLatLng(c);
  if (prevenir) signaler();
}
const signaler = () => { const { lat, lng } = depose!.getLatLng().wrap(); envoyer({ type: 'position', latitude: Math.round(lat * 1e6) / 1e6, longitude: Math.round(lng * 1e6) / 1e6 }); };
carte.on('click', (e) => { if (choisir) deposer(e.latlng, true); });

function recevoir(d: Demande) {
  if (!Array.isArray(d?.points)) return;
  choisir = !!d.choisir;
  const ids = new Set(d.points.map((p) => p.id));
  for (const [id, r] of reperes) if (!ids.has(id)) { r.marque.remove(); reperes.delete(id); }
  for (const p of d.points) {
    if (choisir && p.id === 'choix') { deposer([p.latitude, p.longitude], false, p.genre); continue; }
    const r = reperes.get(p.id), aspect = JSON.stringify([p.genre, p.titre, p.image, p.choisi]);
    if (!r) { const marque = L.marker([p.latitude, p.longitude], { icon: icone(p), title: p.titre, alt: p.titre ?? p.genre, zIndexOffset: p.genre === 'livreur' ? 1000 : 0 }).addTo(carte).on('click', () => envoyer({ type: 'choix', id: p.id })); reperes.set(p.id, { marque, aspect }); }
    else { r.marque.setLatLng([p.latitude, p.longitude]); if (r.aspect !== aspect) { r.marque.setIcon(icone(p)); r.aspect = aspect; } r.marque.setZIndexOffset(p.choisi || p.genre === 'livreur' ? 1000 : 0); }
  }
  // On recadre seulement si la liste change : la personne peut déplacer la carte pendant le suivi.
  const nouveau = [...ids].sort().join() + JSON.stringify(d.centre ?? '');
  if (nouveau === cadre) return;
  cadre = nouveau;
  const places = d.points.map((p) => [p.latitude, p.longitude] as L.LatLngTuple);
  if (places.length > 1) carte.fitBounds(places, { paddingTopLeft: [40, 40], paddingBottomRight: [40, 46 + (d.bas ?? 0)], maxZoom: 16 }); else carte.setView(places[0] ?? (d.centre ? [d.centre.latitude, d.centre.longitude] : DAKAR), places.length ? 16 : d.centre ? 15 : 13);
}
(window as any).recevoir = recevoir;
window.addEventListener('message', (e) => { if (e.source === window.parent && e.data?.destination === 'carte-teranga') recevoir(e.data); });
new ResizeObserver(() => carte.invalidateSize()).observe(document.getElementById('carte')!);
envoyer({ type: 'pret' });

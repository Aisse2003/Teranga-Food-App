/** Cache la barre de défilement grise de Windows. La molette, le doigt et le clavier font toujours défiler. */
/** Mouvements : l'attribut data-a est posé par anime() dans ui.tsx. Seuls le déplacement, l'échelle et l'opacité bougent, pour rester fluide sur un petit téléphone. */
const style = document.createElement('style');
style.textContent = `
* { scrollbar-width: none; } *::-webkit-scrollbar { display: none; }
:root { --sortie: cubic-bezier(.23, 1, .32, 1); }
[role=button], [role=link], [role=radio], [role=checkbox], [role=search], [role=tab] { transition: scale .16s var(--sortie), background-color .18s ease, border-color .18s ease, opacity .18s ease; }
[role=button]:active, [role=search]:active { scale: .97; } [role=link]:active { scale: .985; } [role=radio]:active, [role=checkbox]:active { scale: .99; }
[aria-disabled=true]:active { scale: 1; }
input, textarea { transition: border-color .18s ease, box-shadow .18s ease; } input:focus, textarea:focus { outline: none; border-color: #7A170F !important; box-shadow: 0 0 0 3px rgba(241, 141, 27, .28); }
:focus-visible { outline: 3px solid #F18D1B; outline-offset: 2px; }

@keyframes a-monter { from { opacity: 0; transform: translateY(12px); } }
@keyframes a-tiroir { from { transform: translateY(100%); } }
@keyframes a-fenetre { from { opacity: 0; transform: scale(.95); } }
@keyframes a-bond { 0% { transform: scale(1); } 40% { transform: scale(1.22); } 100% { transform: scale(1); } }
@keyframes a-coche { from { opacity: 0; transform: scale(.6); } }
@keyframes a-pouls { 0% { box-shadow: 0 0 0 0 rgba(241, 141, 27, .55); } 70%, 100% { box-shadow: 0 0 0 12px rgba(241, 141, 27, 0); } }
@keyframes a-os { 50% { opacity: .5; } }

[data-a=ecran] > * > *, [data-a=cascade] > * { animation: a-monter .34s var(--sortie) backwards; }
${[1, 2, 3, 4, 5, 6, 7].map((i) => `[data-a=ecran] > * > :nth-child(${i + 1}), [data-a=cascade] > :nth-child(${i + 1}) { animation-delay: ${i * 35}ms; }`).join('\n')}
[data-a=ecran] > * > :nth-child(n + 9), [data-a=cascade] > :nth-child(n + 9) { animation-delay: 280ms; }
[data-a=monter] { animation: a-monter .3s var(--sortie) backwards; }
[data-a=tiroir] { animation: a-tiroir .32s cubic-bezier(.32, .72, 0, 1); }
[data-a=fenetre] { animation: a-fenetre .22s var(--sortie); }
[data-a=bond] { animation: a-bond .28s var(--sortie); }
[data-a=coche] { animation: a-coche .18s var(--sortie); }
[data-a=pouls] { animation: a-pouls 1.8s ease-out infinite; }
[data-a=os] { animation: a-os 1.4s ease-in-out infinite; }
[role=tab][aria-selected=true] svg { animation: a-bond .28s var(--sortie); }
[data-a=photo] > * { transition: scale .5s var(--sortie); }
@media (hover: hover) and (pointer: fine) {
  [role=link]:hover [data-a=photo] > * { scale: 1.06; }
  [role=button]:hover:not([aria-disabled=true]) { opacity: .92; }
  [data-a=souligne]:hover { opacity: .7; }
}
@media (prefers-reduced-motion: reduce) {
  @keyframes a-monter { from { opacity: 0; } } @keyframes a-fenetre { from { opacity: 0; } } @keyframes a-coche { from { opacity: 0; } }
  [data-a=tiroir], [data-a=bond], [data-a=pouls], [role=tab][aria-selected=true] svg { animation: none; } [role]:active, [role=link]:hover [data-a=photo] > * { scale: 1 !important; }
}`;
document.head.append(style);

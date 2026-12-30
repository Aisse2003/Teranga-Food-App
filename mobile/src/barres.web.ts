/** Cache la barre de défilement grise de Windows. La molette, le doigt et le clavier font toujours défiler. */
const style = document.createElement('style');
style.textContent = '* { scrollbar-width: none; } *::-webkit-scrollbar { display: none; }';
document.head.append(style);

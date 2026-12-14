# Carico Vivo

Sparatutto cooperativo a orde, visto dall'alto, da giocare in due (fino a quattro) sullo stesso schermo.
La mira è automatica: voi pensate a muovervi, a non farvi circondare e a rialzare il compagno quando cade.

**▶ [Gioca subito nel browser](https://aideskpro.com/carico-vivo/)**

![L'ameba madre nella capsula di salvataggio](docs/capsula.png)

La **Riomare** è una nave da trasporto. Un micro asteroide colpisce lo scafo, un tecnico va a controllare
e non torna. Alla radio parla di creature. Meglio andare a vedere. Ma armati.

## Come si gioca

Nessuna installazione e nessuna dipendenza: è HTML e JavaScript puro.

La via più rapida è la [demo online](https://aideskpro.com/carico-vivo/). Per giocare in locale:

1. Scarica il repository.
2. Apri `index.html` con il browser (va bene anche il doppio clic).

| | Tastiera 1 | Tastiera 2 | Controller |
|---|---|---|---|
| Entrare in partita | Spazio | Invio | A |
| Muoversi | WASD | Frecce | Levetta sinistra |

- Le armi sparano da sole al nemico più vicino.
- Chi cade a terra viene rialzato dal compagno che gli resta accanto.
- Le monete sono in comune e si spendono ai terminali: armi nuove, gradi successivi, kit medico.
- I punti DNA restano fra una partita e l'altra e si spendono nella banca del DNA per potenziare i personaggi.
- Le ondate non si azzerano fra un livello e l'altro.
- Il tasto **G** apre il god mode: livello, ondata, armi, attributi, immortalità.

## I livelli

1. **Verifica del danno** – solo formiche, una chiave, e in fondo il millepiedi.
2. **Sala di controllo** – arrivano le larve. Boss: la larva madre.
3. **Controlli ambientali** – le mantidi, due chiavi, pareti contagiate.
4. **Reattore principale** – al buio, a spirale verso il nocciolo, fra polipi che sputano e prese d'aria da cui passano solo loro.
5. **Corsa alla capsula** – autodistruzione avviata: cinque minuti, sirene, e un agglomerato di occhi a sbarrare la strada.
6. **Capsula di salvataggio** – l'ameba madre. E le sue figlie. Tante.

| | |
|---|---|
| ![Il reattore al buio](docs/reattore.png) | ![L'agglomerato di occhi](docs/agglomerato.png) |
| ![Ponte A, ondata 26](docs/mantidi.png) | ![Il millepiedi](docs/millepiedi.png) |
| ![L'introduzione](docs/intro.png) | ![La banca del DNA](docs/dna.png) |

## Com'è fatto

- Canvas 2D, script classici senza moduli e senza build: `js/config.js` (tutti i numeri del gioco),
  `js/map.js` (i livelli), `js/entities.js` (la simulazione), `js/render.js`, `js/input.js`,
  `js/intro.js`, `js/screens.js`, `js/main.js`.
- La simulazione non tocca il DOM e si prova da riga di comando: `node .memory/smoke.js 30 2 - 4`
  (secondi, giocatori, modalità, livello).
- In `.memory/` ci sono gli strumenti di lavoro, descritti nel loro `README.md`.
- Gli sprite delle creature sono generati con un modello di immagini e ripuliti da `.memory/make_sprites.py`;
  il codice è scritto insieme a Claude.

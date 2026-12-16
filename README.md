# Shifightme

Pierre-feuille-ciseaux en ligne, à deux, avec un système de rooms, ou en tournoi jusqu’à 8.
Le premier à gagner **2 manches** de chifoumi remporte le **bonus** : on passe alors à un combat de plateforme façon Smash Bros (Phaser), où chaque joueur incarne l’élément qu’il a joué à la dernière manche. Le but : éjecter l’autre de l’arène. Le gagnant du chifoumi a **une ult en plus**.

## Direction artistique

Style **cahier d’écolier en stop motion** :

- **Accueil** sur une page à grands carreaux (Seyès). Le logo CHIFOUMI en papier mâché arrive, puis l’autocollant **FIGHT** s’écrase d’un coup sur « FOU » ; ensuite les deux flottent ensemble, comme collés (clic sur le logo pour rejouer).
- **Salles** en salle de classe : tableau vert à la craie (code, lien, choix du décor), pupitres avec l’état de chaque place, parquet. Le bouton **« Rejoindre une salle au hasard »** de l’accueil envoie dans une salle de duel ouverte où quelqu’un attend.
- **Chifoumi** : des mains en pixel art secouent « CHI… FOU… MI ! » puis se déplient en stop motion pour former le signe.
- **Combat** : feuille Seyès perforée en fond, plateformes en crayons ou stylos tirés au hasard (même tirage chez les deux joueurs grâce à une graine envoyée par le serveur), personnages dessinés.
- L’effet stop motion vient du « boil » : les contours alternent entre trois versions légèrement différentes, environ 8 fois par seconde.

Tous les dessins (mains, persos, crayons, stylos, papier) sont générés en code dans `client/src/art/`, sauf le logo (`client/src/assets/logo-chifoumi.png`). Polices embarquées : Chewy, Patrick Hand, Cabin Sketch (`@fontsource`).

## Lancer en local

```bash
npm install
npm run dev
```

- client (Vite) : http://localhost:5180
- serveur (Socket.IO) : port 3101 (Vite redirige `/socket.io` vers lui)

### Tester seul : le bot d’entraînement

En dev, la salle d’attente propose **« Jouer contre un bot (test) »**. Le bot rejoint la room comme un vrai joueur (même serveur, mêmes messages) : il choisit au hasard au chifoumi, puis en combat il te poursuit, attaque, se rattrape au bord et utilise son ult quand tu as beaucoup de dégâts. Il demande la revanche tout seul. Au chifoumi, le joueur a un bras en chemise blanche ; le bot débutant a un bras de robot en acier clair avec un voyant bleu, le bot expert un bras en acier sombre avec un voyant rouge (les voyants clignotent). Ces bras sont générés depuis les photos de `client/src/assets/hands` par `tools/hands`.

On peut aussi l’envoyer dans une room existante : `npm run bot -- CODE`. Le bouton est désactivé en production.

Pour jouer à deux sur le même PC, ouvre deux fenêtres côte à côte (pas deux onglets : un onglet caché se fige). La session est gardée par onglet.

Production : `npm run build` puis `npm start` (le serveur sert aussi le client sur le port 3101, ou `PORT`).

Autres scripts : `npm test` (règles et rooms côté serveur), `npm run typecheck`.

## Déroulé d’un match

1. Un joueur crée une room et partage le code (ou le lien `?room=CODE`).
2. **Chifoumi** : chacun choisit en secret ; le serveur révèle les deux choix une fois les deux reçus. Les égalités ne comptent pas.
3. Premier à 2 manches gagnées → **combat**. Éléments = ceux de la dernière manche.
4. **Combat** : 3 vies chacun ; les dégâts (%) augmentent l’éjection. Chaque joueur a 1 ult, le gagnant du chifoumi en a 2.
5. Fin : bouton revanche (les deux doivent accepter).

**Décors** : en attendant son adversaire, le créateur de la salle choisit le fond du combat parmi quatre (Montagnes, Contrôle raté avec son 0/20, Dessin d’enfant, La mer avec son poulpe géant) ou clique sur le dé pour en tirer un au hasard à chaque combat.

## Tournoi (3 à 8 joueurs)

1. Sur l’accueil, **« Créer un tournoi »**. Les autres rejoignent avec le code, comme pour une salle.
2. L’organisateur choisit le nombre de places (3 à 8), complète avec des bots (chacun porte le nom d’un objet de la trousse) et peut retirer n’importe qui avant le début. Il lance dès 3 joueurs. S’il part, le joueur arrivé juste après lui prend la main.
3. Tirage au sort : **quarts** (au-delà de 4 joueurs), **demies**, puis **petite finale** et enfin **finale**. S’il manque des joueurs, certains sont qualifiés d’office au premier tour.
4. Les matchs d’un même tour se jouent en même temps. Entre deux matchs, le tableau à la craie relie chaque match au suivant : les qualifiés (✓) avancent sur un trait allumé, les éliminés (✗) sont barrés, et les perdants des demies descendent vers la petite finale.
   L’organisateur choisit le décor des combats dans le lobby (par défaut : le dé, un décor au hasard à chaque combat).
5. **Spectateur** : quand tu ne joues pas, « Regarder » sur un match en cours permet de le suivre en direct (chifoumi puis combat). Une petite icône œil indique combien de personnes (bots compris) regardent un match. Le spectateur peut envoyer des réactions (😮 👍 👎 ❤️ 😂) qui s’envolent en petits confettis en haut à gauche, chez les joueurs comme chez les autres spectateurs.
6. Podium à la fin, révélé avec suspense (3ᵉ, puis 2ᵉ, roulement de tambour, puis le vainqueur) ; l’organisateur peut relancer un tournoi avec les mêmes joueurs.

Pour qu’un joueur absent ne bloque pas tout le monde :

- chifoumi : 15 s pour choisir, sinon le signe est tiré au hasard ;
- intro du combat : départ automatique au bout de 20 s ;
- combat : 6 minutes maximum entre deux humains, 3 minutes dès qu’un bot joue, puis victoire **aux points** (plus de vies, puis moins de dégâts, puis le gagnant du chifoumi) ;
- quitter ou rester déconnecté plus de 30 s = **forfait** (les matchs suivants sont perdus d’office).

Réglages dans `TOURNAMENT` (`shared/rules.ts`), logique dans `server/tournament.ts` (testée, sans réseau).

### Contrôles

| Action | Touches |
| --- | --- |
| Se déplacer | ← → ou Q/A, D |
| Sauter / double saut (2 sauts pour tous) | ↑, Z/W ou Espace |
| S’accroupir (au sol : moins d’éjection), descendre d’une plateforme, chute rapide | ↓ ou S |
| Coup simple | J (tapé) |
| Coup fort, à charger | J maintenu, seul, avec ↑ ou avec ↓ |
| Spécial | I |
| Ult | K |
| Bouclier | L |
| Attraper | U |

### Éléments

| | Style | Ult |
| --- | --- | --- |
| Pierre | coups les plus forts, tombe vite | **Séisme** : plonge vers le sol, onde de choc autour |
| Feuille | flotte | **Tornade** : projectile qui traverse l’arène |
| Ciseaux | coups les plus rapides | **Coupe-vent** : ruée horizontale qui tranche |

Pendant une **ult**, le personnage encaisse les dégâts sans être éjecté, attrapé ni piégé : seul le bouclier de l’adversaire la contre.

Tous les persos ont la même taille, la même zone de coups, la même portée, le même poids, la même vitesse et 2 sauts.

### Combat avancé

- **Coup fort** : maintenir J charge un coup lent mais violent, vers l’avant, vers le haut (pour lancer un combo aérien) ou vers le bas (balayage des deux côtés). Relâcher tôt donne le coup simple. Si la cible avait déjà 150 % ou plus avant le coup, elle est éjectée d’office.
- **Usure** : répéter le même coup réduit ses dégâts et son éjection. Varier les coups rend toute leur force.
- **Influence de trajectoire** : la direction tenue au moment où l’on est éjecté dévie un peu la trajectoire.
- **Rebord** : en tombant près du bord de la scène principale, le perso s’y accroche. Depuis le rebord : ↑ ou vers la scène pour remonter, Espace pour sauter, J pour remonter en frappant, ↓ pour lâcher.
- **Coup final** : quand un coup va faire perdre la dernière vie, l’action passe au ralenti, puis un grand K.O. s’affiche.
- **Mort subite** (tournoi) : si les vies sont à égalité à la fin du temps, chacun repart avec une vie et 300 % pendant 45 s.

La plateforme principale est toujours une règle d’écolier, pour garder un sol net et un rebord lisible.

### Plein écran sur téléphone

Sur Android, le combat passe en plein écran tout seul. Sur iPhone, Safari ne laisse aucun site masquer ses barres : il faut ouvrir le jeu depuis l’écran d’accueil (Partager, puis « Sur l’écran d’accueil »). Il s’ouvre alors sans barre d’adresse ni onglets. L’intro du combat le rappelle aux joueurs sur iPhone. Le champ de vision s’élargit selon le format de l’écran.

### Langues

Français, anglais, allemand et espagnol. Le drapeau en bas à gauche (au-dessus du son) change la langue, qui est mémorisée. Les textes sont dans `client/src/i18n/`, les messages du serveur sont traduits côté client. Les réglages (vitesses, poids, puissance des coups, ults) sont dans `shared/fighters.ts` ; les règles du match (manches, vies, ults) dans `shared/rules.ts`.

## Architecture

```
shared/    règles, arène, stats des combattants et contrat des messages Socket.IO
server/    Node + Express + Socket.IO
  room.ts        logique d’une room (machine à états, sans réseau, testée)
  tournament.ts  tableau du tournoi : tirage, exemptions, forfaits, enchaînement des matchs (testé)
  index.ts   rooms, connexions, relais du combat
  bot.ts     bot d’entraînement (client Socket.IO avec une physique simplifiée)
client/    Vite + React + TypeScript
  src/net/       connexion socket et hook useRoom
  src/screens/   écrans React (accueil, chifoumi, intro, fin) + montage du jeu
  src/game/      combat Phaser (scène, combattants, arène, effets, HUD)
  src/art/       dessins générés en code (mains pixel art, persos, crayons, papier)
  src/components/ logo animé, tableau, pupitres, main pixel, filtres stop motion
```

- **Chifoumi : le serveur arbitre.** Les choix ne sont jamais envoyés aux clients avant la révélation.
- **Combat : chaque client simule son propre personnage** et envoie sa position environ 30 fois par seconde ; l’adversaire est affiché lissé. Celui qui frappe détecte le contact et envoie le coup, celui qui est touché applique l’éjection. Le serveur garde le compte des vies et des ults (une ult n’est lancée qu’après son accord) et borne les valeurs des coups.
- **Reconnexion** : un jeton par onglet permet de revenir dans la room après un rechargement ou une coupure (30 s de délai, sinon la place est libérée).

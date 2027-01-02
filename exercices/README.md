# Exercices

Page d'exercices pour enfant (CE2-CM1) : maths, français, sciences, histoire et géographie, réponses à taper ou à choisir. Au bout de 6 bonnes réponses, elle débloque du temps libre sur un téléphone Android équipé de Tasker. Ouverte dans un navigateur, elle marche aussi, sans rien débloquer.

Essayer : https://poubellemac.github.io/patrick/exercices/

Une série = 6 bonnes réponses, en alternant français, maths, orthographe et conjugaison (plus une question de sciences, d'histoire ou de géographie). Toutes les réponses s'écrivent, sauf les questions de réflexion. Une faute d'orthographe ou d'accent compte comme une erreur. Après une erreur, l'enfant a un 2e essai, sans voir la réponse : trouvé au 2e essai, le point compte. Après 2 erreurs, la page montre la correction pendant quelques secondes, puis pose une autre question du même niveau et de la même matière.

## Difficulté

Une série : 2 questions de CE2, puis 4 de CM1 (`cm1Minimum`: 4). Avec `cm1Minimum` plus petit, la difficulté monte toute seule : une question de CM1 de plus après 7 jours de jeu, puis tous les 4 jours de jeu (`joursParCran`), jusqu'à 4. On ne monte que si 8 réponses sur 10 sont justes ; on redescend d'un cran si moins de la moitié des 10 dernières le sont.

Dans `reglages` : `debut` est la date de départ (`"2026-12-30"`). Tant qu'il vaut `null`, rien n'est compté. **Changer cette date remet la difficulté à zéro.** Les jours déjà joués depuis la nouvelle date restent comptés. `joursParCran` règle les délais. Un jour sans exercice ne compte pas.

## Questions de réflexion

`reflexions` contient de petites histoires sans bonne ni mauvaise réponse : `{"q": "…", "choix": ["…", "…", "…"], "aide": "…"}`. Toute réponse compte comme bonne, puis la page affiche `aide`. Elles sortent en 2e question de la 2e série du jour, `reflexionsParSemaine` jours par semaine au plus (0 pour arrêter), un jour sur deux si possible, dans l'ordre de la liste, puis on recommence.
Elles ne comptent ni dans la difficulté, ni dans l'historique. La réponse choisie est gardée 60 jours, sur le téléphone seulement (`memoire_exo_reflexions.txt`). Le SMS du soir n'en parle pas.

Dans une question à choix, on touche une réponse, on peut en changer, puis on touche « Valider ».

## Changer les exercices

Tout est dans `exercices.json`. La page va le chercher en ligne à chaque ouverture, puis toutes les 10 minutes : rien à changer sur le téléphone. Sans réseau, elle garde la dernière copie.

- `reglages` : bonnes réponses, minutes de temps libre, et `partDevoirs` (0,75 : en maths et en conjugaison, 3 questions sur 4 viennent des leçons, le reste est tiré au hasard) ;
- `minutesParSerie` : minutes de temps libre après la 1re série du jour, la 2e, etc. La dernière valeur sert pour toutes les suivantes, et on repart au début chaque jour. Sans cette liste, `minutes` sert toujours. Tasker accepte de 1 à 30 minutes ;
- `pause` : `{"apres": 60, "duree": 60}`. Après 60 minutes de temps libre gagné, la page affiche « Attendre 10 h 50 », l'heure de reprise, arrondie à la dizaine de minutes du dessus. Les questions continuent dessous pour s'entraîner : elles comptent dans les résultats du jour, mais ne font pas gagner de temps libre et ne changent pas l'heure. Avant, elle affiche le temps qui reste : « Reste 40 minutes de jeu ». 60 minutes sans jouer remettent le compteur à zéro. Le temps passé à répondre et le code adulte ne comptent pas comme du jeu. Sans ce réglage, pas de pause ;
- `cm1Minimum` (4) : nombre de questions CM1 en fin de série dès le premier jour ;
- `qcm` (`false`) : `true` remet les questions à choix ;
- `qcmDebut` (2) : les 2 premières questions sont des QCM ; `partQcm` (0,5) : ensuite, environ une sur deux. Ces deux réglages sont aussi dans `reglages` ;
- `devoirs` : les leçons. `matiere` : français, maths, orthographe, conjugaison ou monde. `poids` (facultatif) : 3 fait sortir la leçon 3 fois plus souvent ;
- `problemes` et `conjugaison` : pour les questions tirées au hasard.

Une question : `{"q": "La moitié de 8 ?", "r": ["4"], "aide": "4 + 4 = 8", "niveau": 1}`. En option :
- `r` : plusieurs réponses acceptées, la première est celle affichée ;
- `niveau` : 1 = CE2 vraiment facile (par défaut), 2 ou 3 = plus dur ou CM1. Les 2 premières questions d'une série sont prises dans le niveau 1 : pas de grosse opération, pas de date à savoir ;
- `faux` : 2 ou 3 mauvaises réponses. La question sort alors tantôt en QCM, tantôt à écrire (inutile si la réponse est un nombre entier) ;
- `choix` : 2 à 5 propositions, dont la première réponse de `r`. La question sort toujours en QCM, donc jamais si `qcm` vaut `false` ;
- `indice` : `true` affiche la première lettre et le nombre de lettres quand il faut écrire la réponse ;
- `avant` : pronom affiché devant la réponse ;
- `memoriser` : mot montré, puis caché, à écrire de mémoire ;
- `horloge` : `[8, 45]` dessine l'heure ; `polygone` : `5` dessine une figure à 5 côtés.

Le dépôt est public : jamais de nom d'enfant, d'école, ni de photo de devoirs ici.

## Mise à jour de la page sur le téléphone

Le téléphone ouvre une copie locale. `chargeur.js` y prend `index.html` et `page.js` du site, qui servent à partir de l'ouverture suivante, puis il réessaie toutes les 10 minutes.
Si la version du site ne démarre pas (erreur, ou aucune question après 20 secondes), il la refuse et reprend la copie du téléphone.
Dans la scène de Tasker, `localStorage` est absent : `chargeur.js` garde la mémoire dans des fichiers `memoire_*.txt`, avec `tk.readFile` et `tk.writeFile`.
`chargeur.js` lui-même, le nom de la tâche « PN Code adulte » et Tasker ne se changent que par câble.

## Historique et SMS du soir

La page garde 60 jours d'historique (`historique` : séries, réponses, et `[bonnes, posées]` par notion). Les essais faits avant `reglages.debut` disparaissent ce jour-là.

Dans Tasker, elle écrit aussi `sms_du_jour.txt` : la date (AAAA-MM-JJ) sur la 1re ligne, le texte des chiffres du jour sur la 2e. Tasker envoie ce texte à 23 h 05 et y ajoute ses propres phrases. Pour changer le texte du SMS, il suffit donc de changer `texteSms` dans `page.js` : 300 caractères au plus, avec le mot « Exercices ».

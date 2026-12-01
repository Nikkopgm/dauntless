---
name: colosses-et-monstres
description: Concevoir et ajouter des monstres et des colosses (boss) dans « Écho des Colosses » — fiche dans data.js, modèle animé dans creatures.js, apparition, attaques signalées au sol, phase de furie, équilibrage et mise en scène. À utiliser pour créer, modifier ou équilibrer un ennemi ou un boss.
---

# Monstres et colosses

## Les trois fichiers à toucher

1. **`game/data.js` → `MONSTERS`** : nom affiché, niveau, PV, vitesse, `size` (échelle), XP, or,
   distance d'aggro et de laisse, `boss: true` pour un colosse, et la liste `attacks`.
2. **`game/creatures.js` → `CREATURES[type]`** : modèle 3D, longueur (`len` × `size`), noms des clips
   (`idle`, `walk`, `run`, `attack`, `death`), palette `tint` et parties lumineuses `glow`.
3. **`game/data.js` → `SPAWNS`** : `{ type, zone, count }` pour une population, `{ type, at: [x, z] }` pour un boss
   (une clairière est automatiquement dégagée autour, sans arbres ni herbe haute).

L'identifiant (`sanglier`, `loup`…) sert aux quêtes et aux sauvegardes : ne jamais le renommer,
changer seulement `name`.

## Attaques (toutes annoncées au sol en rouge)
| type | effet | paramètres |
|---|---|---|
| `bite` | coup devant | `range`, `windup`, `dmg` |
| `slam` | zone circulaire autour du monstre | `radius`, `maxRange` |
| `charge` | ruée en ligne droite | `length`, `width`, `minRange`, `maxRange` |
| `leap` | saut sur la position du joueur | `radius`, `minRange`, `maxRange` |

`windup` = temps de lecture pour le joueur. L'animation d'attaque est calée dessus (`animateCreature`).
`recover` = temps de vulnérabilité après le coup : c'est la fenêtre de riposte.

## Repères d'équilibrage
- Un monstre commun meurt en 4–8 coups au niveau de sa zone ; un colosse en 60–120 coups.
- `windup` : ≥ 0,55 s pour un monstre commun, ≥ 0,9 s pour les grosses attaques de boss.
- Dégâts : un coup commun = 5–12 % des PV du joueur ; une grosse attaque de boss = 20–30 %.
- Furie (sous 40 % de PV) : attaques 25 % plus rapides, +25 % de dégâts, +30 % de vitesse — l'annoncer.
- Chaque colosse doit avoir au moins une attaque de zone et une de distance, pour forcer l'esquive.

## Mise en scène d'un colosse
- Taille 3 à 4 (`size`) : il doit dominer l'écran ; corps sombre, une seule partie lumineuse forte
  (plaques, cornes, ventre) qui attire l'œil et ressort au bloom.
- Arène dégagée (rayon ≥ 34 m), au bout d'un chemin, avec un repère visible de loin.
- Barre de boss en haut d'écran déjà gérée (`updateHud`).
- Idées à ajouter : rugissement à l'aggro (secousse caméra + son), débris/poussière à l'atterrissage
  d'un `leap`, nuée de braises en furie, ralenti de 0,3 s au coup fatal (voir `game-feel`).

## Vérifier
Galerie (`game/dev/gallery.html?set=creatures`) pour la taille et les couleurs, puis en jeu à côté
du monstre (`verif-visuelle`). Tester un combat complet : signaux lisibles, animation synchronisée,
mort qui s'enfonce dans le sol, réapparition après `respawnT`.

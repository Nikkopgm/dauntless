---
name: game-feel
description: Améliorer les sensations de jeu d'« Écho des Colosses » — caméra, impacts, secousses, arrêt sur image à l'impact, vibrations du téléphone, sons, effets de coups et retours visuels. À utiliser quand le combat ou les déplacements manquent de punch, de clarté ou de réactivité.
---

# Sensations de jeu (« game feel »)

Objectif : chaque action du joueur reçoit une réponse **immédiate, lisible et proportionnée**.

## Déjà en place (game/main.js)
- Caméra à suivi doux qui se recentre derrière le joueur, collision avec bâtiments, rochers et cimes
  d'arbres (`blockedAt`, `camDistCur`).
- Secousse d'écran (`shake`) sur les grosses attaques, chiffres de dégâts, critiques, flash rouge du
  monstre touché, signaux d'attaque au sol, esquive avec invulnérabilité.
- Uniforme `uHurt` dans l'étalonnage (`post.grade.uHurt`) : bord d'écran rouge, prêt à être branché.

## À ajouter, par ordre de rentabilité
1. **Arrêt sur image à l'impact (hit-stop)** : 40–70 ms où `dt` est multiplié par 0,05 quand un coup
   touche (100 ms sur un critique ou un coup de boss). Ajouter une variable `hitStop` décomptée dans `tick`.
2. **Vibration** : `navigator.vibrate?.(15)` sur un coup donné, `40` sur un coup reçu, `[30, 40, 60]` à la
   mort d'un colosse. Toujours protégé par `?.` (iOS ne vibre pas).
3. **Bord rouge quand on est blessé** : `post.grade.uHurt.value = 1` dans `hurtPlayer`, puis décroissance.
4. **Sons** (WebAudio, fichiers courts .ogg/.mp3 < 30 Ko, CC0 : Kenney « Impact Sounds », « RPG Audio ») :
   coup, esquive, coup reçu, mort de monstre, montée de niveau, ambiance par zone en fondu.
   Débloquer l'audio au premier toucher (contrainte mobile).
5. **Recul du monstre** touché (0,3 m dans la direction du coup) et petite animation `hit` si le modèle en a une
   (`CREATURES[type].anims.hit`).
6. **Traînée d'arme** pendant les attaques (ruban additif qui suit la main) et étincelles au contact.
7. **Caméra de combat** : léger zoom arrière quand un boss est engagé (camDist 11 → 14), recentrage sur
   la cible verrouillée.

## Règles
- Un effet de retour ne doit jamais masquer un signal d'attaque ennemi.
- Proportionnalité : petit coup = petit effet. Garder les gros effets pour les moments rares.
- Tout effet coûteux doit respecter la qualité graphique (`QUALITY`), voir `rendu-3d-pro`.
- Tester sur téléphone en jouant 5 minutes : la fatigue (secousses, flashs) compte autant que le punch.

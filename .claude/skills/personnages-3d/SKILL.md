---
name: personnages-3d
description: Trouver, préparer et intégrer de vrais personnages 3D animés (héros, villageois, créatures) dans « Écho des Colosses » — sources CC0 vérifiées, pipeline tools/build-assets.mjs (meshopt, WebP), chargement, animations, couleurs, liseré lumineux, crédits. À utiliser pour ajouter ou remplacer un personnage, un PNJ, une animation ou un pack d'assets 3D.
---

# Personnages 3D animés

## Sources gratuites retenues (licence CC0, usage commercial libre)

| Besoin | Pack | Miroir GitHub accessible depuis la session |
|---|---|---|
| Héros (style chibi) | KayKit Adventurers (Kay Lousberg) | déjà dans `game/models/` |
| Villageois animés (24 animations : Idle, Walk, Run, Wave, Interact, Sword_Slash, Death…) | Quaternius Ultimate Modular Men / Women | `agentkaerf/FreeModels` → `Ultimate Modular … /Individual Characters/glTF` |
| Animaux animés (Wolf, Bull, Stag, Deer, Fox, Horse…) | Quaternius Ultimate Animated Animals | `trebeljahr/quaternius-showcase` → `public/glb/animals_pack` |
| Petits monstres (Frog, Rat, Snake, Spider, Wasp) | Quaternius Easy Enemy | `…/easy_enemies_pack` |
| Gros monstres / boss (Trex, Triceratops, Stegosaurus, Velociraptor…) | Quaternius Animated Dinosaurs | `…/dinosaurs_pack` |
| Monstres « mignons » (Yeti, Demon, Cyclops, YellowDragon…) | Quaternius Cute Animated Monsters | `agentkaerf/FreeModels` → `Cute Animated Monsters - Aug 2020/glTF` |
| Tenues fantasy modulaires + 130 animations | Quaternius Modular Character Outfits Fantasy + Universal Animation Library 2 | `agentkaerf/FreeModels` |
| Squelettes guerriers/mages | KayKit Character Pack Skeletons | `KayKit-Game-Assets/kaykit-character-pack-skeletons-1.0` |

Toujours vérifier le fichier `License*.txt` du pack. Éviter les catalogues mélangés (licences variables).
Les sites quaternius.com, polyhaven.com, itch.io ne sont **pas** joignables depuis la session cloud :
passer par les miroirs GitHub (clone sans historique et sans blobs, puis `git checkout HEAD -- <fichiers>`).

```bash
GIT_LFS_SKIP_SMUDGE=1 git -c gc.auto=0 clone -q --depth 1 --filter=blob:none --no-checkout https://github.com/<owner>/<repo> /home/user/mirrors/<repo>
git -C /home/user/mirrors/<repo> ls-tree -r HEAD --name-only | grep -i glb   # liste sans télécharger
git -C /home/user/mirrors/<repo> checkout HEAD -- "chemin/vers/Modele.glb"   # télécharge seulement ce fichier
```
Ne pas utiliser `ls-tree -l` (télécharge tous les blobs pour connaître leur taille).

## Pipeline

1. Ajouter le modèle à la bonne section de `tools/build-assets.mjs` (créatures, villageois, village, nature).
2. `cd tools && npm install && SHOWCASE=… FREEMODELS=… npm run assets` → fichiers optimisés dans `game/models/`
   (meshopt + WebP ; un personnage pèse 150–900 Ko).
3. Inspecter les noms de matériaux et d'animations (le script `inspect` décrit dans `verif-visuelle`).
4. Déclarer le modèle :
   - créature → `CREATURES` dans `game/creatures.js` (`file`, `len`, `anims`, `tint`, `glow`)
   - villageois → `VILLAGERS` (par id de PNJ de `data.js`) ou `WANDERERS` (passants avec un trajet)
   - héros → `MODEL_CFG` dans `game/models.js` (armes à afficher, animations d'attaque)
5. Vérifier dans `game/dev/gallery.html?set=creatures|npc` puis en jeu (`verif-visuelle`).
6. Ajouter une ligne à `game/models/CREDITS.md`.

## Règles d'intégration
- Charger via `loadGLB` (assets.js) : cache partagé + décodeur meshopt. Chemins relatifs au dossier du jeu.
- Un personnage par instance : `cloneSkinned()` (SkeletonUtils), jamais `scene.clone()` pour un modèle animé.
- Cloner les matériaux avant de les recolorer, sinon tous les exemplaires changent.
- Taille : `fitSize(model, taille, 'height' | 'length')` — jamais d'échelle « magique ».
- Liseré lumineux : `rimModel(model, force)` — il détache le personnage du décor, surtout la nuit.
- Une animation par état d'IA ; `LoopOnce` + `clampWhenFinished` pour attaque et mort ;
  `timeScale` calé sur la durée de l'attaque (`dur`) pour que le coup tombe à la fin du signal au sol.
- Ne mettre à jour le `mixer` que des personnages visibles (distance < brouillard).

## Recolorer un modèle Quaternius
Les modèles Quaternius utilisent des couleurs unies par matériau (pas de texture).
Le nom du matériau ne dit pas toujours quelle partie il couvre (ex. « Purple » = tout le corps du
tricératops). Méthode : teinter un matériau à la fois en rouge vif dans la galerie pour l'identifier,
puis choisir une palette sombre et désaturée pour le corps et réserver l'émissif (lave, givre,
magie) à une petite partie (yeux, plaques, ventre) : le bloom fera le reste.

---
name: rendu-3d-pro
description: Règles et recettes pour les décors et le rendu 3D d'« Écho des Colosses » (three.js r160, mobile) — ciel et cycle jour/nuit, brouillard par zone, post-traitement (bloom, étalonnage), eau, herbe GPU, végétation instanciée, particules, niveaux de qualité et budgets de performance. À utiliser dès qu'on touche à l'ambiance visuelle, à un décor, à un shader ou aux performances graphiques du jeu (dossier game/).
---

# Rendu 3D « wow » sur mobile — Écho des Colosses

Le jeu tourne dans le navigateur du téléphone. Chaque effet doit **rester beau ET tenir 30-60 i/s**
sur un téléphone moyen. Toujours penser « un seul appel de dessin pour des milliers d'objets ».

## Où vit quoi

| Module | Rôle |
|---|---|
| `game/gfx/env.js` | Ciel physique (addon `Sky`), soleil/lune, étoiles, nuages, brouillard teinté par zone, carte d'environnement (reflets). Palette par hauteur du soleil : tableau `KEYS`. Brouillard par zone : `ZONE_FOG`. |
| `game/gfx/post.js` | Post-traitement : `RenderPass → UnrealBloomPass → OutputPass (ACES) → GradeShader → FXAA`. Résolution dynamique (`post.adapt`). `detectQuality()` choisit low/medium/high. |
| `game/gfx/terrainmap.js` | Texture RGBA demi-flottant : R altitude, G densité d'herbe, B teinte (prés → marais), A neige. Lue par l'eau, l'herbe et les particules. |
| `game/gfx/water.js` | Eau : vagues, couleur selon la profondeur (lue dans la carte du terrain), écume de berge, Fresnel, reflet du soleil. |
| `game/gfx/grass.js` | Herbe GPU : 16k/42k/80k brins selon la qualité, champ qui suit le joueur (modulo), vent, herbe couchée autour du joueur, fleurs. |
| `game/gfx/particles.js` | Lucioles, braises, neige, pollen, spores — tout animé dans le vertex shader, dosé par zone et par heure. |
| `game/gfx/materials.js` | Patchs `onBeforeCompile` : `addWind` (feuillage), neige sur les sapins, `addRim`/`rimModel` (liseré lumineux des personnages). Uniformes partagés : `shared.uTime`, `uRimColor`. |
| `game/world/nature.js` | Arbres, buissons, fleurs, rochers (Quaternius). Instanciés par modèle et par matériau, tri toutes les 0,2 s : hors champ → ignoré, proche → modèle complet, loin → `_lod`. |
| `game/world/village.js` | Bâtiments fusionnés par matériau (≈15 appels pour tout le village), fenêtres allumées la nuit, feux de camp (2 lumières max). |
| `main.js` → `updateWorldFx` | Appelle chaque frame : env, eau, herbe, particules, nature, village. Les poids de zone sont recalculés toutes les 0,25 s. |

## Budgets (mesurés avec `__game.stats()`)

| Qualité | Appels de dessin | Triangles | Ombres | Résolution |
|---|---|---|---|---|
| low (téléphones modestes) | ≤ 250 | ≤ 600 k | 1024², PCF | ≤ 1,25× |
| medium (téléphones récents) | ≤ 400 | ≤ 1 M | 2048² | 0,75–1,5× dynamique |
| high (ordinateur) | ≤ 550 | ≤ 1,5 M | 2048², PCF doux, MSAA 4× | 1–2× dynamique |

Règles :
- **Jamais de `PointLight` par monstre ou par objet** : chaque lumière ponctuelle alourdit tous les shaders. Utiliser l'émissif + le bloom. Seules les 2 lumières de feux de camp (les plus proches) existent.
- Un `InstancedMesh` à `count = 0` doit avoir `visible = false` (sinon appel de dessin vide).
- Les personnages animés lointains sont masqués (`g.visible`) et ne projettent d'ombre qu'à moins de 45 m.
- Pas de nouvelle texture > 1024², toujours en WebP via `tools/build-assets.mjs`.
- Toute nouvelle passe de post-traitement doit être désactivable en qualité `low`.

## Recettes

**Changer l'ambiance d'une heure de la journée** : éditer une ligne de `KEYS` dans `gfx/env.js`
(élévation du soleil, couleur/intensité du soleil, ciel/sol hémisphérique, brouillard, exposition).
Tester avec `?t=0.30` (matin), `0.50` (midi), `0.735` (coucher), `0.86` (nuit).

**Ambiance d'une zone** : `ZONE_FOG` (couleur, distance, part de mélange) + dosage des particules
dans `particles.update` + densité/teinte d'herbe dans `terrainmap.js`.

**Ajouter un élément de décor instancié** : l'ajouter à la liste `nature` de `tools/build-assets.mjs`,
reconstruire, puis une entrée dans `KINDS` de `world/nature.js` (hauteur cible, `far`, ombre, collision)
et une règle de placement par zone. Vérifier dans `game/dev/gallery.html?set=nature`.

**Nouvel effet de shader sur un matériau standard** : passer par `onBeforeCompile` (voir `addWind`)
et **toujours** définir `customProgramCacheKey`, sinon three.js réutilise le mauvais programme.

**Objet lumineux** : couleur > 1 (ex. `color.multiplyScalar(2.4)`) ou `emissiveIntensity` > 1 → le bloom
fait le halo. Ajouter un sprite additif avec `glowTexture()` (assets.js) pour la qualité `low`.

## Pièges connus
- `ShaderMaterial` avec brouillard : `fog: true`, uniformes `THREE.UniformsLib.fog` fusionnés, et les
  includes `fog_pars_*`, `fog_vertex` (nécessite une variable `mvPosition`), puis dans le fragment
  `tonemapping_fragment` → `colorspace_fragment` → `fog_fragment`.
- Les textures flottantes 32 bits ne se filtrent pas sur beaucoup de mobiles : utiliser `HalfFloatType`.
- Les géométries meshopt sont quantifiées (entiers normalisés) : passer par `bakeStatic` (assets.js)
  avant toute transformation de sommets.
- Vérifier visuellement avec le skill `verif-visuelle` après chaque changement.

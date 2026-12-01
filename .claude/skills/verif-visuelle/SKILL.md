---
name: verif-visuelle
description: Vérifier en images et en chiffres chaque changement visuel d'« Écho des Colosses » — lancer le jeu, se téléporter dans une zone, fixer l'heure, faire des captures avec Playwright, lire les statistiques de rendu et la galerie des modèles. À utiliser après toute modification du rendu, des décors, des personnages ou des performances, avant de déclarer le travail terminé.
---

# Vérification visuelle

## Lancer
```bash
cd game && python3 -m http.server 8123 &
```

## Paramètres d'URL de test (main.js)
| Paramètre | Effet |
|---|---|
| `?auto=mage` | saute l'écran titre et démarre avec cette classe |
| `&pos=-140,10` | téléporte le joueur (x, z) |
| `&yaw=1.2` | orientation de la caméra (radians) |
| `&t=0.735` | fixe l'heure (0,25 lever, 0,5 midi, 0,75 coucher, 0,86 nuit) et met le temps en pause |
| `&gfx=low\|medium\|high` | force la qualité graphique |

Points de repère : village `0,8` · prés `-140,10` · forêt `10,-150` · marais `140,20` · volcan `20,150` ·
Ronceroc `0,-205` · Pyrocorne `0,215`.

Dans la console : `__game.stats()` (appels de dessin, triangles, résolution, nombre d'instances),
`__game.tp(x, z)`, `__game.setCam(yaw, pitch, dist)`, `__game.env.time`, `__game.monsters`.

## Captures avec Playwright (Chromium déjà installé)
```js
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await page.goto('http://localhost:8123/?auto=guerrier&t=0.3&pos=0,8');
await page.waitForTimeout(25000);              // le rendu logiciel est très lent : attendre le décor
console.log(await page.evaluate(() => JSON.stringify(window.__game.stats())));
await page.screenshot({ path: 'village.png', timeout: 90000 });
```
- Le GPU logiciel (SwiftShader) est 10 à 50 fois plus lent qu'un téléphone : ne pas juger la fluidité
  dessus, seulement l'image et les chiffres. Attendre 20–30 s avant la capture.
- Cliquer via `page.evaluate(() => el.click())` : `page.click` expire quand le rendu monopolise la page.
- Lancer avec `NODE_PATH=$(npm root -g)` si `require('playwright')` échoue.

## Galerie des modèles
`game/dev/gallery.html?set=creatures|npc|nature|village` aligne tous les modèles avec les réglages du jeu
(couleurs, tailles, animation de marche). Parfait pour vérifier un nouvel asset ou une palette.

## Lister les matériaux et animations d'un .glb sans navigateur
```js
// node inspect.mjs fichier.glb
import fs from 'fs';
const b = fs.readFileSync(process.argv[2]), j = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)));
console.log((j.materials || []).map((m) => m.name), (j.animations || []).map((a) => a.name));
```

## Liste de contrôle avant de conclure
- [ ] Aucune erreur dans la console (chargement, shaders).
- [ ] Captures des zones touchées, de jour et de nuit (`t=0.3` et `t=0.86`).
- [ ] `__game.stats()` dans les budgets de `rendu-3d-pro` (qualité `medium` = cible téléphone).
- [ ] Caméra jamais coincée dans un bâtiment ou un arbre sur les captures.
- [ ] Personnages : bonne taille, bonne orientation (ils avancent tête en avant), animations jouées.

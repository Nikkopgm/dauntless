# Écho des Colosses

Jeu mobile d'action-RPG en monde ouvert : chasse aux colosses et chaîne de quêtes.
Jouable dans le navigateur du téléphone (HTML5 + Three.js, aucune installation).

## Lancer
    cd game && python3 -m http.server 8000
Puis ouvrir http://<ip-du-pc>:8000 sur le téléphone (même Wi-Fi), en paysage.
« Ajouter à l'écran d'accueil » pour le lancer comme une appli.

## Graphismes
- Ciel physique avec cycle jour/nuit complet (lever, coucher de soleil, nuit étoilée avec lune), nuages
- Post-traitement : halo lumineux (bloom), étalonnage cinéma, vignette ; résolution adaptée en direct à la fluidité
- Herbe dense qui ondule au vent et se couche sous les pas, eau animée avec écume et reflets, coulées de lave lumineuses
- Forêts de vrais arbres (sapins enneigés, bosquets, arbres tordus du marais), fleurs, fougères, champignons, falaises
- Village médiéval : auberge, forge, moulin, clocher, écurie, marché ; fenêtres qui s'allument la nuit, feux de camp
- Lucioles, braises, neige, pollen et spores selon la zone et l'heure
- Créatures animées : aurochs, loups de givre, crapauds, drakes ardents ; colosses Ronceroc et Pyrocorne
- Villageois animés qui saluent le joueur, habitants qui flânent
- Bouton ⚙️ : qualité Bas / Moyen / Ultra (choisie automatiquement selon l'appareil, mémorisée)

## Jeu de rôle
- Roue de 5 sorts par classe (25 sorts : bonds, météores, chaînes d'éclairs, charges, buffs, ultimes…), touches 1 à 5
- Arbre de talents : 3 branches (Férocité, Ténacité, Arcanes), 1 point par niveau
- Sac 🎒 : 7 emplacements d'équipement, 36 places, comparaison des objets, vente et recyclage
- Raretés Neutre, Rare, Épique, Légendaire ; le butin tombe des monstres (faisceau lumineux de la couleur de la rareté)
- Récolte de matériaux (fer, bois, herbes, cristaux, obsidienne) et dépouilles de monstres
- Forge : armes, armures, bijoux et potions ; catalyseurs (éclats, essence de colosse) pour viser les raretés hautes
- Arme légendaire offerte au début de l'aventure
- Zoom caméra (boutons ＋/－, pincement à deux doigts, molette), jeu en paysage

## Contenu
- Personnages 3D animés (course, attaques, sorts, esquive, mort)
- 5 classes jouables : Guerrier, Paladin, Voleur, Chasseur, Mage (compétence spéciale propre à chacune)
- Textures procédurales (herbe, bois, tuiles, pierre, métal, cuir, écailles, fourrure), ciel en dégradé, reflets sur les armures
- Monde ouvert 600×600 : village de Brumeval, Prés d'Or, Sylve Noire, Marais Brumeux, Crêtes de Braise
- 4 types de monstres, 2 colosses (boss) avec attaques signalées au sol et phase de furie
- 10 quêtes enchaînées (tuer, récolter, livrer un message), 5 PNJ avec ❗ / ?
- Combo à 3 coups, esquive avec invulnérabilité, compétence de zone, potions
- Niveaux, XP, or, améliorations d'arme, mini-carte, sauvegarde automatique

## Crédits
Héros : « KayKit Adventurers » par Kay Lousberg (www.kaylousberg.com), licence CC0.
Créatures, villageois, village et nature : packs de Quaternius (quaternius.com), licence CC0.
Détail fichier par fichier : `models/CREDITS.md`.
Moteur 3D : three.js (licence MIT).

## Modifier le contenu
- `data.js` : monstres, PNJ, quêtes, objets. `rpg/data.js` : sorts, talents, raretés, matériaux, recettes. `creatures.js` : modèle 3D et couleurs de chaque monstre et PNJ.
- `main.js` : moteur de jeu. `gfx/` : ciel, post-traitement, eau, herbe, particules. `world/` : nature et village.
- Nouveaux modèles 3D : `../tools/build-assets.mjs` (optimisation), vérification dans `dev/gallery.html`.
- Tests : `?auto=mage&pos=x,z&t=0.75&gfx=medium` démarre directement à un endroit et une heure donnés.
- Les skills `.claude/skills/` décrivent les règles de rendu, d'intégration des personnages, des monstres,
  des sensations de jeu et de vérification visuelle.

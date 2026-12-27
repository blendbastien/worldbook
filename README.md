# Worldbook · Manhwa

**The Last Horizon · 2.0.0 · Foundry VTT 13**  
[Manifeste Forge](https://github.com/blendbastien/worldbook/releases/download/v2.0.0/module.json) · [Dernière version](https://github.com/blendbastien/worldbook/releases/latest)

![Millionbell au crépuscule](app/art/eos.webp)

Dans The Forge, ouvrir le Bazaar et utiliser *Install From Manifest* avec le manifeste de cette version. Redémarrer le monde pour charger le nouveau lecteur.

## Lire pendant une partie

- Sélectionner une illustration pour prévisualiser le monde, puis cliquer sur **Consulter la fiche** ou de nouveau sur la même illustration. Le bouton paysage agrandit l’illustration.
- **Présentation** rassemble les caractéristiques du monde. **Enjeux** expose les événements en cours et distingue les hypothèses des faits établis. Les liens latéraux mènent directement aux notices.
- **Origines** permet de ne retenir que les profils indiqués comme jouables. Les badges d’origine sont conservés.
- La touche `/` ouvre la recherche dans les neuf mondes. Les accents et les apostrophes sont facultatifs. Les flèches verticales et Entrée permettent de choisir un résultat. Cocher « Inclure les archives » pour ajouter les textes historiques.
- Les signets sont propres au navigateur, au monde Foundry et au compte de jeu. Le lecteur ne modifie aucun acteur ni journal.
- Les flèches gauche et droite changent de monde. F11 permet de basculer en plein écran. Échap ferme la vue active ou revient à l’atlas.

## Réglages du MJ

Le contrôle de scène ouvre l’atlas. Les réglages historiques `playersCanOpen`, `sidebarButtons` et `images` restent disponibles. La Bibliothèque Manhwa peut toujours réparer les chemins des images. Dans **Images des mondes**, le choix par défaut privilégie les images personnalisées du MJ et remplace les anciennes images Forge standard par les neuf illustrations intégrées. Les modes « Illustrations du module uniquement » et « Images Forge et personnalisées » conservent les adresses. Une illustration absente déclenche un repli local et un avertissement pour le MJ.

Le Worldbook est un ouvrage partagé. Les joueurs autorisés peuvent lire toutes les rubriques, y compris les archives. Ne pas y ranger de secrets de campagne.

## Intégration et sources

La Carte Stellaire peut utiliser le module sans autre dépendance de la suite.

```js
const wb = game.modules.get("last-horizon-worldbook")?.api;
if (wb?.canOpen()) wb.open("eos");
```

Le même appel sans argument ouvre la fenêtre ou la rappelle au premier plan. Les identifiants sont `eos`, `andromeda`, `clockwork`, `cordelia`, `eryndor`, `hyperion`, `inertia`, `nova` et `triangulum`. L’API expose aussi `images()` et `imagesDialog()`.

- `scripts/main.js` gère ApplicationV2, les réglages et le dialogue entre Foundry et le lecteur.
- `app/worldbook.html`, `app/reader.js`, `app/index.js`, `app/icons.js` et `app/atlas.css` forment le lecteur autonome. Pour l’ouvrir localement, servir le dossier via HTTP.
- `app/data/worlds.json` contient les présentations et les enjeux. Les trois volumes regroupent les notices. Conserver l’ordre des entrées pour préserver les liens et signets.
- `app/data/archives.json` conserve le texte de la version 1.11.0 extraite de la dernière archive disponible lors de la refonte. Les chiffres de recensement sont historiques. Ils ne suivent pas la Carte Stellaire en temps réel.
- Les polices Cinzel et Figtree sont embarquées avec leurs licences SIL OFL dans `app/fonts`.

## Édition du lore

Les notices suivent les chronologies pour Clockwork (an 6 993) et Eryndor (an 1 987 de la Nuit). Les articles évitent de donner une durée concurrente. Hyperion décrit le Couloir Ascendant. Les relevés divergents de Nova, de la cartographie et les anciennes versions des textes sont conservés dans **Archives**. Ces choix de lecture restent révisables.

## Tests et livraison

Node 22.7 ou plus récent et Python 3.10 ou plus récent. Les deux tests de navigateur utilisent Playwright avec Chromium. La variable d’environnement `CHROMIUM` permet de préciser un exécutable. Les tests simulent les interfaces de Foundry 13.

```sh
node tests/data.mjs
python3 tests/host.py
python3 tests/reader.py
python3 tools/package.py
```

Mettre à jour la version du manifeste, les références versionnées du lecteur et le lien de téléchargement. Publier le tag du commit testé avec les deux fichiers `module.json` et `build/last-horizon-worldbook.zip`. Le ZIP reproductible contient le dossier `last-horizon-worldbook/` et les seules ressources du module.

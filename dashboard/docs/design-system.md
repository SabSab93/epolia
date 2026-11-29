# Choix du socle Admin

Le dashboard de référence aligne un rail d’espaces à gauche et des cartes de raccourci avec titre, pictogramme et flèche. Son design system distingue les surfaces de page, de navigation et de conteneur. Il prévoit 16 ou 24 px dans les cartes selon la largeur. L’observation visuelle de ces planches a guidé la composition. Les couleurs et polices proviennent du thème Epolia.

| Élément | Décision | Usage dans Admin |
| --- | --- | --- |
| BaseTitle | Reprendre | Une prop `level` pour h1–h4. H2 conserve sa vraie condensation à 75 %. |
| BaseIcon | Reprendre | Material Symbols compilés un par un. Icônes décoratives près d’un libellé. |
| BaseCard | Adapter | Même conteneur et mêmes slots. Marges `md/lg`, zone de source alignée en pied. |
| BaseCardButton | Garder pour plus tard | Son état sélectionné sert à un choix. QuickAccessCard compose BaseCard avec RouterLink pour ouvrir une rubrique. |
| BaseButton | Garder pour plus tard | Les variantes métier et le chargement serviront aux futures actions. Le menu mobile a un bouton de dépliage natif. |
| Rail et groupes de raccourcis | Adapter | AdminSidebar est commun aux pages. DashboardSection regroupe les cartes par espace. UnderConstruction reçoit le titre de chaque rubrique. |

Les polices locales, niveaux de titre, couleurs de marque, focus, arrondi de 8 px et espacements 4/8/12/16/24/32/48 viennent de [epolia-front au commit de référence](https://github.com/SabSab93/epolia-front/tree/6ff05a6aabf2effe99851175e96ed94629a1848f). Les poids de titres et leur interligne deviennent des tokens dans `typography.css`.

Les variantes Admin sont des propositions. Dans `main.css`, `canvas` et `border` mélangent le vert Epolia au blanc pour distinguer page et cartes. `rail` mélange vert et anthracite, `rail-hover` l’éclaircit. `apricot` mélange orange et blanc pour le fond d’état. Le bandeau réutilise `secondary-hover`. Les couleurs, le motif du bandeau et le menu mobile restent à valider sur l’application.

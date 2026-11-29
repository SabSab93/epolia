# Epolia Admin

Application Vue de pilotage interne. L’accueil présente le sprint et deux livrables fictifs avec leurs tickets de référence. Les espaces Gestion de projet, Marketing et Administration Epolia ouvrent leurs rubriques en construction.

## Démarrer en local

Avec Node 24.21 (`nvm use` si nvm est installé), depuis ce dossier :

```sh
npm ci
npm run dev
```

Ouvrir [le tableau de bord](http://127.0.0.1:5174). Les exemples sont définis dans [demo.ts](src/domains/dashboard/demo.ts). La démo fonctionne sans API, compte ni fichier d’environnement.

## Vérifier

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run build-storybook
```

`npm run storybook` ouvre les composants sur le port 6006. Voir [les choix du socle UI](docs/design-system.md) et [le ticket Epolia #8](https://github.com/SabSab93/epolia/issues/8).

# Epolia Admin

Application Vue de pilotage et d’administration interne. L’accueil présente le sprint et deux livrables fictifs avec leurs tickets de référence.

## Démarrer en local

Avec Node 24.21 (`nvm use` si nvm est installé), depuis ce dossier :

```sh
npm ci
npm run dev
```

Ouvrir [le tableau de bord](http://127.0.0.1:5174). Les exemples de pilotage sont définis dans [demo.ts](src/domains/dashboard/demo.ts) et restent consultables sans API.

Pour [modérer les demandes de prestations](http://127.0.0.1:5174/administration/demandes-prestations), démarrer l’API Epolia avec la migration de [Back #71](https://github.com/SabSab93/epolia-back/issues/71) et ouvrir la [connexion administrateur](http://127.0.0.1:5174/administration/connexion) avec un compte `ADMIN` provisionné par l’équipe. La session reste en mémoire pendant la navigation et une actualisation demande de se reconnecter.

Vite relaie `/api` vers `http://127.0.0.1:3000`. Définir `EPOLIA_ADMIN_API_URL` au lancement pour utiliser un autre port local. Hors Vite, le serveur qui héberge Admin doit relayer `/api` vers le backend Epolia sur la même origine HTTPS.

## Vérifier

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run build-storybook
```

`npm run storybook` ouvre les composants sur le port 6006. Voir [les choix du socle UI](docs/design-system.md) et [le ticket Epolia #8](https://github.com/SabSab93/epolia/issues/8).

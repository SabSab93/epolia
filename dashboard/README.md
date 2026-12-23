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

## Simuler la livraison du tableau de bord

Consulter le [guide des déploiements et des rollbacks](../DEPLOIEMENTS.md) avant de pousser un tag. Pour la version `0.1.0` du tableau de bord, utiliser `dev-v0.1.0-rc0` en DEV, `pp-v0.1.0-rc0` en PP ou `v0.1.0` pour simuler la PROD. Le tag stable doit viser le dernier commit de `main` ou de `release/v0.1.0`.

**Admin release (simulation)** contrôle le tag puis enchaîne **Tests / quality**, **Build Docker**, **Execute Plan** et **Execute Apply**. En DEV et PP, Apply est automatique. L’image du tableau de bord reste sur la machine de test. Le serveur Admin et ses migrations ne sont pas encore inclus.

Dans **Actions**, ouvrir l’exécution au nom du tag pour voir les étapes et leur résultat. GitHub affiche un seul **Execute Apply** pour la cible du tag. Si le plan échoue, cette étape est ignorée. Après un incident temporaire, utiliser **Re-run jobs** → **Re-run all jobs** sur cette exécution pour recalculer le plan et refaire la confirmation PROD. Le tag et le commit restent identiques. Pour corriger le code, pousser un nouveau tag.

Pour le tag stable, ouvrir **Review deployments** → **prod-simulation** → **Approve and deploy**. La personne qui a poussé le tag peut confirmer. Garder la liste des approbateurs de cet environnement GitHub à jour lors de chaque arrivée ou départ de collaborateurs en écriture. La confirmation ne déclenche aucun déploiement réel.

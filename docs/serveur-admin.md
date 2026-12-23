# Lancer le serveur Admin

Dans le dépôt `epolia`, `dashboard/` contient le tableau de bord Vue et `server/` son serveur Express. La version est celle de `dashboard/package.json`. Utiliser Node 24.21 comme pour le tableau de bord.

Depuis la racine du dépôt, ouvrir un premier terminal.

```sh
cd server
npm ci
npm run dev
```

Dans un autre terminal, vérifier le serveur puis démarrer le tableau de bord.

```sh
curl -fsS http://127.0.0.1:3001/api/health
cd dashboard
npm ci
npm run dev
```

La réponse attendue est `{"status":"ok"}`. Ce contrôle vérifie que le processus répond. Vue et Express démarrent indépendamment. Le proxy Vite reste raccordé à l’API métier sur le port 3000 tant que la connexion Admin dédiée n’est pas activée.

## Configuration locale

Le serveur écoute sur `127.0.0.1`, port `3001` par défaut. Pour changer le port, définir `PORT` dans `server/.env`. Ne placer aucune donnée confidentielle dans le client Vue.

`ADMIN_ENV` vaut `local` par défaut. L’API métier locale est `http://127.0.0.1:3000`. Les valeurs `dev` et `pp` désignent la même API DEV sur Render. Une cible `BUSINESS_API_URL` contradictoire empêche le démarrage. La PROD reste simulée.

## Vérifier la modification

Dans `server/`, exécuter `npm run typecheck`, `npm run lint`, `npm test` et `npm run build`. Le workflow **Quality Check** vérifie le serveur et le tableau de bord sur les PR et sur `main`. Pour les tags, **Deployment** réutilise ces contrôles sur le même commit.

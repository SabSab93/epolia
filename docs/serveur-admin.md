# Lancer le serveur Admin

Dans le dépôt `epolia`, `dashboard/` contient le tableau de bord Vue et `server/` son serveur Express. La version est celle de `dashboard/package.json`. Utiliser Node 24.21 comme pour le tableau de bord.

Depuis la racine du dépôt, ouvrir un premier terminal.

```sh
cd server
npm ci
npm run prisma:generate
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

## Base Admin isolée

Les comptes, les sessions et les habilitations sont dans le schéma PostgreSQL `admin`. L’adresse est unique dans ce schéma. L’API publique garde ses propres comptes. Une adresse commune ne transfère aucun accès.

Après `npm ci`, lancer `npm run prisma:generate` dans `server/`. Pour tester les migrations, partir d’un PostgreSQL 14 **neuf et jetable**. Avec Docker disponible, exécuter ces commandes depuis `server/`.

```sh
docker run --name epolia-admin-test --rm -d -p 127.0.0.1:55432:5432 -e POSTGRES_DB=epolia_admin_test -e POSTGRES_PASSWORD=only-in-tests postgres:14-alpine
docker exec epolia-admin-test pg_isready -U postgres -d epolia_admin_test
# Attendre que le serveur accepte les connexions avant la suite.
TEST_PG_PORT=55432 bash tests/integration/database.sh
```

Le script requiert `psql`, crée les rôles et les données fictives, vérifie les refus de lecture et d’écriture, puis rejoue la migration sans perdre les comptes. Les mots de passe du script sont réservés au test isolé. Fermer cette instance jetable avec `docker stop epolia-admin-test` une fois les essais terminés.

Seul `admin_migrator` possède le schéma et utilise `ADMIN_MIGRATION_URL`. Le serveur utilise `ADMIN_DATABASE_URL` avec `admin_runtime`, qui ne peut ni modifier le schéma ni changer les mots de passe. Le compte public ne reçoit aucun droit sur `admin`.

Pour la future mise en service, reproduire la séparation des rôles et vérifier les droits effectifs sur les tables métier. DEV et PP partageront l’espace de test. Seule la livraison DEV pourra appliquer une migration après validation. La PROD aura sa propre base, ses propres rôles et ses propres secrets. Les connexions hors de la base locale sont bloquées dans cette version.

## Sessions internes

Le serveur peut démarrer sans base pour le contrôle de santé. Les routes de connexion restent alors absentes. Pour tester l’authentification avec l’instance jetable, renseigner uniquement côté serveur `ADMIN_DATABASE_URL` avec le rôle `admin_runtime`, la base `epolia_admin_test` et le schéma `admin`. Le serveur ne reçoit pas les identifiants de migration.

Le premier contrôle du mot de passe ouvre une demande de trois minutes qui ne donne aucun accès. La session complète expire après une heure. Le serveur conserve uniquement une empreinte de son identifiant et vérifie l’état du compte à chaque accès. La déconnexion retire la session en cours. La désactivation et le changement des accès de connexion révoquent toutes les sessions du compte. Aucun compte n’est créé à la connexion.

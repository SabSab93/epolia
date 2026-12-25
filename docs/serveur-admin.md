# Lancer le serveur Admin

Dans le dépôt `epolia`, `dashboard/` contient le tableau de bord Vue et `server/` son serveur Express. La version est celle de `dashboard/package.json`. Utiliser Node 24.21 comme pour le tableau de bord.

## Quelle API appeler ?

| Depuis | Destination | Données |
| --- | --- | --- |
| Application publique `epolia-front` | `VITE_API_URL` du Front, API métier sur Render en DEV et PP | Profils, justificatifs et décisions métier |
| Tableau de bord `dashboard/` | `/api` sur la même adresse Vercel, servi par `server/` | Connexion interne, double authentification, sessions et habilitations |
| Serveur Admin | Supabase du projet `epolia-admin-dev`, schéma `admin` | Comptes internes uniquement, sans accès à la base de Mélissa |
| Serveur Admin vers le Back public | `BUSINESS_API_URL` sur Render en DEV | Justificatifs en simulation locale. Les demandes de prestations restent en attente. |

L’étudiant dépose son certificat auprès du Back. Un agent ouvre **Administration Epolia → Justificatifs étudiants**. Le serveur Admin vérifie ses droits puis demande la pièce au Back. La décision reste dans le Back. L’étudiant retrouve son statut par le Front habituel. Aucun justificatif n’est copié dans la base Admin.

### Vérifier le raccordement des dossiers

Pour tester les deux serveurs ensemble, suivre le [guide de répétition de la bascule des comptes et du retour arrière](bascule-comptes-admin.md).

Le raccordement est fermé par défaut. Sans clé, l’écran indique que le traitement est indisponible. Aucun compte réel n’est nécessaire aux tests. En local, le serveur Admin signe chaque opération avec une clé de test éphémère. Le Back en vérifie la signature avec la clé publique correspondante.

1. Préparer un dossier fictif en attente, daté, dont l’antivirus a autorisé le fichier. Essayer avec un compte **Projet** seul, puis avec **Dossiers étudiants** ou **Accès complet**. Seuls ces deux derniers droits permettent de consulter et décider.
2. Vérifier le nom et l’heure de dépôt, télécharger le justificatif et vérifier ses dates. Corriger les dates avant d’approuver si nécessaire. Pour un refus, indiquer un motif que l’étudiant peut comprendre.
3. Ouvrir le même dossier avec deux comptes. Seule la première décision est conservée. Si la réponse est interrompue, utiliser **Vérifier le dossier**. Cette action relit le statut sans renvoyer la décision. Si le dossier a quitté la file, vérifier le résultat côté étudiant.
4. Retirer l’habilitation et vérifier le refus sur l’appel suivant. Comparer deux comptes fictifs ayant le même e-mail. Le compte public ne doit pouvoir ni décider ni connaître l’identité de l’agent. Conserver un compte interne actif disposant de l’accès complet.

**Après accord pour la DEV uniquement**, suivre la [procédure du Back](https://github.com/SabSab93/epolia-back/blob/main/STUDENT_VERIFICATION_DEPLOYMENT.md) avant de renseigner `ADMIN_RECORDS_PRIVATE_KEY` (clé privée RSA au format PEM, au moins 2 048 bits) sur le serveur Admin. Garder la clé hors du navigateur, de Git et des journaux. En cas de panne, retirer cette clé pour fermer le traitement. Une suspension ne doit réactiver aucun ancien accès.

## Démarrage local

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

La réponse attendue est `{"status":"ok"}`. Ce contrôle vérifie que le processus répond. Vue et Express démarrent indépendamment. Vite transmet les appels du tableau de bord au serveur Admin sur le port 3001. Si ce port change, définir aussi `EPOLIA_ADMIN_API_URL` au lancement de Vite avec une adresse HTTP sur `127.0.0.1` et le nouveau port. Le port 3000 est réservé au Back.

## Configuration locale

Pour un premier lancement local, copier [server/.envtemplate](../server/.envtemplate) dans `server/.env` si ce fichier n’existe pas. **Vérifier `ADMIN_ENV` avant tout essai.** Avec `dev`, le serveur lancé sur le Mac consulte la vraie base Admin DEV. Avec `local`, il ne peut utiliser que la base locale de test. Laisser les variables de connexion vides pour un simple test de santé.

Le serveur écoute sur `127.0.0.1`, port `3001` par défaut. Pour changer le port, définir `PORT` dans `server/.env`. Ne placer aucune donnée confidentielle dans le client Vue.

`ADMIN_ENV` vaut `local` par défaut. L’API métier locale est `http://127.0.0.1:3000`. La valeur `dev` désigne l’API métier DEV sur Render. Une cible `BUSINESS_API_URL` contradictoire empêche le démarrage. En PROD, le serveur utilise sa propre base Supabase. L’accès aux dossiers étudiants reste fermé.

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

## DEV hébergée

Sur la [DEV Admin protégée](https://epolia-admin-dev-sabristis-projects.vercel.app/administration/connexion), passer d’abord la protection Vercel, puis se connecter avec son compte interne et son code à six chiffres. Un compte GitHub, Vercel ou un compte de l’application publique ne crée aucune habilitation Admin.

Vercel construit Vue et Express depuis la racine du dépôt. `api/handler.mjs` accepte seulement l’environnement Preview du projet DEV. Les routes Vue utilisent `index.html`. Les appels `/api` restent sur la même origine et conservent le cookie de protection Vercel. Le serveur vérifie séparément le jeton de session Admin.

- **Serveur DEV** — configurer `ADMIN_ENV=dev`, `BUSINESS_API_URL=https://epolia-api-dev.onrender.com` et `ADMIN_SUPABASE_REF`. Marquer `ADMIN_DATABASE_URL` et `ADMIN_FACTOR_KEY` comme secrets dans Vercel Preview. Le serveur utilise `admin_runtime` via le pool de transactions sur le port 6543. Conserver la clé de double authentification, nécessaire pour relire les facteurs existants.
- **Migrations** — garder `ADMIN_ENV=dev`, la même référence de projet et `ADMIN_MIGRATION_URL` dans `server/.env.migrate` réservé au responsable. Utiliser `admin_migrator` sur le port 5432 du pool de sessions. Depuis `server/`, vérifier avec `node --env-file=.env.migrate node_modules/prisma/build/index.js migrate status`. Pour une migration validée sur la bonne cible, remplacer `status` par `deploy`, puis contrôler à nouveau. Le build ne lance aucune migration.
- **Certificat** — les deux connexions vérifient le nom du serveur et le certificat public [Supabase Root 2021 CA](../server/prisma/supabase-ca.crt). Pour le renouveler avant le 26 avril 2031, vérifier le certificat fourni dans Supabase → Database → Settings → SSL configuration.
- **Secrets** — garder les fichiers privés hors de Git et de Vercel. Ne jamais utiliser un préfixe `VITE_` pour une clé, une URL PostgreSQL ou un accès au serveur. Réserver les données de test jetables aux tests locaux.

En cas d’erreur, vérifier la cible et la connexion dans le tableau de bord Supabase. Si le projet gratuit est en pause, le relancer avant de tester. Une réponse 401 de l’API sans session est attendue. Une page de connexion Vercel indique que la protection du site doit d’abord être franchie. Le [guide des livraisons](../DEPLOIEMENTS.md#livrer-une-version-admin) décrit les publications DEV et PROD par tag.

## Sessions internes

Le serveur peut démarrer sans base pour le contrôle de santé. Les routes de connexion restent alors absentes. Pour tester l’authentification avec l’instance jetable, renseigner uniquement côté serveur `ADMIN_DATABASE_URL` avec le rôle `admin_runtime`, la base `epolia_admin_test` et le schéma `admin`. Le serveur ne reçoit pas les identifiants de migration.

Le premier contrôle du mot de passe ouvre une demande de trois minutes qui ne donne aucun accès. La session complète expire après une heure. Le serveur conserve uniquement une empreinte de son identifiant et vérifie l’état du compte à chaque accès. La déconnexion retire la session en cours. La désactivation et le changement des accès de connexion révoquent toutes les sessions du compte. Aucun compte n’est créé à la connexion.

## Premier accès et récupération en local

Utiliser des données fictives. Préparer une instance locale neuve comme indiqué plus haut, en ajoutant `--setup-only` à la commande `database.sh` pour démarrer avec zéro compte interne. Les tests complets utilisent une autre instance.

1. Définir côté serveur `ADMIN_DATABASE_URL` avec le rôle d’exécution et `ADMIN_FACTOR_KEY` avec une clé aléatoire de 32 octets en hexadécimal. Réserver `ADMIN_MIGRATION_URL` au terminal de provisionnement. Les deux URL utilisent le port local du conteneur et se terminent par `/epolia_admin_test?schema=admin`. Ne pas donner les accès de migration au serveur en fonctionnement.
2. En présence du membre de l’équipe, associer une nouvelle clé TOTP de 20 octets, en base32 sans remplissage, dans son application d’authentification. Choisir six chiffres et une période de 30 secondes. Vérifier le premier code avec la personne.
3. Depuis `server/`, le responsable transmet à `node src/provision.ts bootstrap` un objet JSON sur l’entrée standard via un canal privé. Les champs sont `email`, `password` (12 à 128 caractères), `secret` (clé TOTP) et `code` (chaîne de six chiffres). Aucun secret en argument, dans les journaux ou dans Git. Cette commande locale nécessite la clé du serveur et les droits de provisionnement.
4. `bootstrap` crée le premier compte avec accès complet uniquement si la base Admin est vide. Utiliser ensuite `create` pour les autres comptes, qui démarrent sans habilitation. Attendre le prochain code pour se connecter.
5. Pour une récupération, vérifier l’identité hors de l’application avec l’équipe puis utiliser `recover` avec une nouvelle clé, son premier code et un nouveau mot de passe. Les droits restent inchangés. Toutes les anciennes sessions et les demandes en attente sont invalidées. Aucun mécanisme de récupération public ne peut appeler cette commande.

## Habilitations de l’équipe

Chaque personne peut cumuler Projet, Marketing, Dossiers étudiants, Prestations et Signalements. Un compte nouvellement créé n’a aucune rubrique. Le droit Accès complet inclut les cinq rubriques et donne seul le droit de consulter et de modifier les accès de l’équipe. Il faut conserver au moins un compte actif avec accès complet. Avant de retirer cet accès à une personne, l’attribuer à une autre et vérifier sa connexion.

Le serveur relit les droits à chaque opération protégée, même pour une session déjà ouverte. Les essais utilisent exclusivement des données fictives. Sur l’accueil, les accès rapides suivent les habilitations. **Ouvrir le tableau GitHub** mène au suivi réel pour les personnes autorisées. Les exemples de sprint restent repliés sous **Données de démonstration**.

## Inviter une personne en DEV

1. Envoyer d’abord [l’adresse de connexion Admin DEV](https://epolia-admin-dev-sabristis-projects.vercel.app/administration/connexion) à la personne. Si Vercel demande une autorisation, elle se connecte avec son compte Vercel et demande l’accès. Accepter sa demande pour cette DEV dans Vercel et vérifier qu’elle arrive à la page de connexion Epolia. [Les demandes d’accès Vercel](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication#access-requests) sont limitées à une personne externe par compte Hobby.
2. Sur cette même DEV, avec **Accès complet**, ouvrir **Accès de l’équipe → Invitations → Inviter un membre**. Renseigner le prénom, le nom, l’adresse et les rubriques. L’accès complet inclut la gestion des autres membres.
3. Vérifier le récapitulatif, générer le lien et le copier avant de fermer. L’envoyer soi-même en privé à l’adresse vérifiée. Le lien donne accès à l’activation du compte. Il est valable 24 h et ne doit pas être publié dans un ticket.
4. La personne ouvre le lien dans le navigateur autorisé, vérifie son identité et ses droits, choisit son mot de passe puis scanne le QR code. Une saisie manuelle est possible sur téléphone. Elle confirme avec le code à six chiffres puis attend le code suivant pour se connecter.
5. Cliquer sur **Actualiser les comptes et les invitations** puis **Membres et droits** pour retrouver son compte. En cas d’erreur d’adresse ou de droits avant activation, révoquer et recommencer. Un renouvellement remplace le lien précédent et relance les 24 h. Si le QR code change après réouverture, utiliser le plus récent. Si le compte est déjà actif, modifier ses droits dans **Accès de l’équipe**.

Le navigateur transmet le jeton du lien au serveur dans l’en-tête d’autorisation puis le compte est créé avec les données de l’invitation. Une validation réussie consomme le lien dans la même transaction. Le rôle d’exécution peut appeler cette opération sans recevoir de droit d’insertion directe sur les comptes.

En local, Vite appelle le serveur du Mac sur le port 3001. Avec `ADMIN_ENV=dev` et les paramètres de la DEV, ce serveur et Vercel partagent les mêmes comptes Supabase Admin. Pour les tests automatisés, utiliser la base jetable décrite plus haut. Un lien généré sur localhost ne fonctionnera pas depuis un autre appareil.

## Tester le tableau de bord

1. Démarrer le serveur avec sa base locale et sa clé, puis ouvrir [le tableau de bord](http://127.0.0.1:5174). Saisir le mot de passe du compte fictif, puis le code à six chiffres de l’application d’authentification.
2. Avec un accès complet, ouvrir **Accès de l’équipe → Membres et droits**. En cas de modification simultanée, recharger les comptes et relire les droits avant de reprendre. Choisir un compte interne déjà créé, cocher les rubriques et sélectionner **Enregistrer les accès**. Pour restreindre un accès complet, décocher cette case et sélectionner les rubriques à conserver.
3. Essayer avec un compte limité au Marketing. Seuls Accueil et Marketing apparaissent dans le menu. Ajouter Dossiers étudiants et Signalements pour faire apparaître Administration avec ces deux raccourcis. Les signalements restent en construction.
4. Retirer un droit et essayer le lien direct. Le serveur refuse dès le prochain appel. Le menu est actualisé à la navigation et au retour sur l’onglet. Une actualisation de la page efface la session en mémoire et demande une nouvelle connexion.
5. Pour terminer, utiliser **Se déconnecter** dans le menu. Cette action vise uniquement la session Admin. Le compte public reste indépendant.

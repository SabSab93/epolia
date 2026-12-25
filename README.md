# Epolia Admin

[Ouvrir la DEV](https://epolia-admin-dev-sabristis-projects.vercel.app/administration/connexion) · [Voir le tableau GitHub](https://github.com/users/SabSab93/projects/7)

## Démarrer sur le Mac

Installer Node 24 avec npm et ouvrir Docker Desktop. Vérifier que `server/.env` est prêt.

<details>
<summary>Première installation sur un Mac</summary>

Préparer `server/.env` à partir de [server/.envtemplate](server/.envtemplate) si le fichier manque. Conserver `PORT=3001` et le bloc DEV avec `ADMIN_ENV=dev`. Retirer les valeurs locales en double. Récupérer `ADMIN_SUPABASE_REF`, `ADMIN_DATABASE_URL` et `ADMIN_FACTOR_KEY` auprès de l’équipe par un canal sécurisé. Utiliser le rôle `admin_runtime` et laisser `ADMIN_MIGRATION_URL` commentée. Garder ce fichier hors de Git.

Le premier lancement installe les dépendances dans Docker. Les changements dans les dossiers `src/` sont pris en compte automatiquement. Relancer la commande après une modification des dépendances ou de la configuration.

</details>

Ouvrir un terminal dans le dossier qui contient les dépôts Epolia.

```sh
cd epolia-admin
npm run dev
```

Quand Vite est prêt, ouvrir [l’Admin local](http://127.0.0.1:5174/) et utiliser son compte Admin DEV avec son code à six chiffres. **Ctrl+C** arrête les deux services.

Docker Compose démarre Vue et Express sur le Mac. **Les données sont partagées avec la DEV** via Supabase Admin. Les changements de code restent locaux. Le démarrage ne lance aucune migration.

<details>
<summary>Connexion indisponible</summary>

Vérifier [la santé du serveur via le tableau de bord](http://127.0.0.1:5174/api/health). La réponse attendue est `{"status":"ok"}`. Sinon, vérifier Docker Desktop et le terminal. Si le serveur répond, vérifier les paramètres de la DEV dans `server/.env` et la disponibilité de Supabase. Une actualisation du navigateur demande une nouvelle connexion.

</details>

## Guides

- [Inviter un membre, gérer les droits et vérifier les dossiers](docs/bascule-comptes-admin.md)
- [Suivre les sprints, les livraisons et les visites Instagram](docs/pilotage.md)
- [Publier une version et revenir en arrière](DEPLOIEMENTS.md#livrer-une-version-admin)
- [Composants et styles du tableau de bord](dashboard/docs/design-system.md)

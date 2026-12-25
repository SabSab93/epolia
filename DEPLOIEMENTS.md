# Déployer Epolia

Dans le dépôt à livrer, place-toi sur le commit testé, sur `main` ou sur ta branche. Choisis **une seule ligne** et lance les deux commandes dans l’ordre.

Remplace `228` par le numéro de ton issue ou adapte la version dans les deux commandes. À chaque nouvel essai, augmente le numéro `rc` (`rc0`, `rc1`, `rc2`…).

## Back

| Environnement | 1. Créer le tag | 2. Lancer le déploiement |
| --- | --- | --- |
| DEV · test | `git tag test-228-rc0` | `git push origin test-228-rc0` |
| DEV · version candidate | `git tag v1.0.0-rc0` | `git push origin v1.0.0-rc0` |
| PROD · simulation | `git tag v1.0.0` | `git push origin v1.0.0` |

## Front

| Environnement | 1. Créer le tag | 2. Lancer le déploiement |
| --- | --- | --- |
| DEV | `git tag dev-228-rc0` | `git push origin dev-228-rc0` |
| PP · Vercel | `git tag pp-v0.1.0-rc1` | `git push origin pp-v0.1.0-rc1` |
| PROD · simulation | `git tag v0.1.0` | `git push origin v0.1.0` |

La PP partage l’API et les données de la DEV. En PP et en PROD, reprends la version du `package.json`.

## Livrer une version Admin

La version doit correspondre à celle de `dashboard/package.json` et de `dashboard/package-lock.json`.

| Environnement | 1. Créer le tag | 2. Lancer le déploiement |
| --- | --- | --- |
| DEV · Vercel | `git tag dev-v1.0.0-rc2` | `git push origin dev-v1.0.0-rc2` |
| PROD · Vercel | `git tag v1.0.0` | `git push origin v1.0.0` |

GitHub compile le dashboard une seule fois pour Docker et Vercel. Si la validation PROD attend plus de sept jours, relance toutes les étapes du workflow pour reconstruire les fichiers.

**Après ton accord**, GitHub publie le tableau de bord et son serveur sur [epolia-admin.vercel.app](https://epolia-admin.vercel.app). La base PROD est séparée. Les dossiers étudiants restent fermés en attendant l’API PROD.

## Suivre la livraison

Ouvre **Actions → Deployment** dans le [Back](https://github.com/SabSab93/epolia-back/actions/workflows/release-tag.yml), le [Front](https://github.com/SabSab93/epolia-front/actions/workflows/web-release.yml) ou l’[Admin](https://github.com/SabSab93/epolia/actions/workflows/admin-release.yml), puis sélectionne ton tag.

- **DEV et PP** démarrent sans validation manuelle. Vercel publie la DEV Admin et la PP Front. En DEV, les tags Front et Back simulent la mise en ligne. Le Back peut publier une image Docker.
- **PROD** attend ton accord. Vérifie la version dans **Execute Plan**, puis clique sur **Review deployments → Approve and deploy** pour lancer **Execute Apply**. Le Front et le Back restent en simulation pour la PROD.
- **En cas d’échec**, ouvre la première étape rouge pour lire l’erreur.

## Préparer le rollback

Le retour en arrière est simulé. Le site et les données restent inchangés.

1. Ouvre **Actions → Rollback → Run workflow** sur `main`. Choisis l’environnement (`test` pour la DEV du Back) et laisse les autres champs vides.
2. Dans **Execute Plan**, compare la version actuelle (**Active**) et la précédente (**Restore**).
3. En DEV ou PP, relance avec le code du plan dans **Confirmation**. En PROD, valide avec **Review deployments → Approve and deploy**.

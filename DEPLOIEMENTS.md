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

**Retour réel sur Vercel** pour l’Admin DEV et PROD et le Front PP. Le Back et les autres cibles Front restent en simulation. Pour un exercice sans impact, choisis **Rollback Test**.

1. Ouvre **Actions → Rollback → Run workflow** sur `main`. Choisis la cible et laisse les autres champs vides. Si tu passes par le commentaire de la PR de release, recopie son **Delivery ID**.
2. Dans **Execute Plan**, vérifie le domaine, la version active, la précédente et les changements. Arrête-toi si tu as un doute.
3. En DEV ou PP, relance **Run workflow** avec le même compte, la même cible et le code du plan dans **Confirmation**. En PROD, valide **Review deployments → Approve and deploy**.
4. Vérifie **Execute Apply**, la version sur le site et la connexion. Si une erreur survient après la demande de bascule, vérifie d’abord le domaine dans Vercel.

Il faut deux livraisons vérifiables du même environnement. Un ancien plan, un tag déplacé ou une modification du schéma Admin bloque le retour. Aucune migration n’est annulée.

Pour annuler le code d’une PR fusionnée, utilise **Revert** sur sa page GitHub puis teste et fusionne la PR inverse. Une version publiée par tag demande une action de livraison séparée.

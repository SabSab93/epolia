# Livrer Epolia et revenir à la version précédente

**Sprint 6 · PROD simulée · 0 € sans carte bancaire.** Pour un exercice sans publication, choisir le [test dans GitHub Actions](#tester-dans-github-actions-sans-publier-de-tag) ou les [répétitions locales](#répétitions-locales). En cas d’incident, commencer par [identifier la version servie](#identifier-la-version-servie), puis [préparer le rollback](#préparer-le-rollback).

## Se repérer dans GitHub Actions

| Workflow | Quand intervient-il ? |
| --- | --- |
| **Quality Check** | Vérifie le code, lance les tests et compile le projet sur les PR et sur `main` dans les trois dépôts. **Deployment** réutilise ces contrôles sur le commit du tag. |
| **Deployment** | Démarre quand on pousse un tag. La PP Front peut être publiée sur Vercel. La PROD reste simulée. |
| **Release PR Automation** | Signale les changements d’une PR de release, par exemple `release/v1.0.0` vers `main`. Une PR ordinaire est ignorée. |
| **Rollback** | Ouvrir ce workflow pour [revenir à la version précédente](#préparer-le-rollback) à partir des livraisons vérifiées. La restauration reste simulée. |
| **Rollback Test** | Permet de [s’entraîner sur deux versions fictives](#tester-dans-github-actions-sans-publier-de-tag) sans tag. Le test tourne aussi sur les PR qui modifient ce parcours. |

Après **Deployment** ou **Release PR Automation**, le workflow **Rollback** peut afficher **Update rollback link**. Cette opération automatique vérifie le raccourci de la PR de release. Elle ne restaure aucune version et ne demande aucune intervention. Une ligne marquée *Skipped* indique que GitHub a ignoré l’opération.

## Annuler une PR ou rétablir un service

| Situation | Action |
| --- | --- |
| La PR est encore ouverte | **Close pull request** laisse `main` intact. Vérifier si un tag a déjà livré ce commit. Fermer la PR ne retire aucune version en ligne. |
| La PR est fusionnée et il faut retirer son code | En bas de la PR, choisir [Revert](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/reverting-a-pull-request). Examiner la nouvelle PR, tester puis fusionner. En cas de conflit, préparer un correctif ciblé. Préserver les migrations appliquées. La fusion peut relancer la DEV automatique. |
| La PROD attend encore l’accord | Refuser dans **Review deployments**. Si Apply a déjà commencé, vérifier la version servie même après annulation du workflow. |
| La version en service est défectueuse | Rétablir en priorité le service après accord, puis corriger le code dans une PR. Le retour peut retirer plusieurs changements. Vérifier les commits concernés dans le plan. |

Exemple pour la future PROD, si `v1.0.1` est défectueuse et `v1.0.0` compatible, redéployer l’artefact validé de `v1.0.0` et vérifier la version servie. Conserver les deux tags et préparer `v1.0.2` pour la correction. **Supprimer un tag ou annuler une PR de release ne restaure aucun service.** La [simulation de rollback depuis Actions](#préparer-le-rollback) fonctionne même sans PR de release.

## Choisir le dépôt et la cible

Ne marquer que le dépôt modifié. Les déploiements automatiques existants sur `main` restent indépendants des tags. Le Front DEV et le Front PP utilisent **la même API DEV et la même base Supabase DEV**. Il n’existe aucune API PP.

| Dépôt et workflow dans Actions | Premier essai DEV | Correction DEV | Candidat | Stable, PROD simulée |
| --- | --- | --- | --- | --- |
| [Back · Deployment](https://github.com/SabSab93/epolia-back/actions/workflows/release-tag.yml) | `test-228-rc0` ou `test-nom-de-feature` | `test-228-rc1` | `v1.0.0-rc0` en DEV | `v1.0.0` |
| [Front · Deployment](https://github.com/SabSab93/epolia-front/actions/workflows/web-release.yml) | `dev-228-rc0` | `dev-228-rc1` | `pp-v0.1.0-rc0` en PP | `v0.1.0` |
| [Admin · Deployment](https://github.com/SabSab93/epolia/actions/workflows/admin-release.yml) | `dev-v0.1.0-rc0` | `dev-v0.1.0-rc1` | — | `v0.1.0` |

**Attention avant de pousser.** Un tag PP Front peut réellement publier sur le [site Vercel protégé](https://epolia-pp.vercel.app). Le Back peut réellement publier une image dans GHCR. Un tag DEV Admin peut mettre à jour le site protégé et son serveur. Les bascules Back et Front DEV par tag restent simulées. Aucun tag ne distribue l’application mobile.

1. Partir d’une branche déjà poussée et d’un commit testé. Pour le Front DEV et PP d’une même correction, garder le même commit. Utiliser uniquement des minuscules. Pour corriger un candidat PP, incrémenter `rc0` en `rc1`. Après une stable `v0.1.0`, préparer une nouvelle version, par exemple `v0.1.1`.
2. Pour une stable protégée, viser le sommet de `release/vX.Y.Z` dans le dépôt concerné. Back et Admin acceptent aussi le sommet de `main`. Les mêmes règles de sommet s’appliquent au candidat Back `vX.Y.Z-rcN`. Seul le Front dispose d’une PP, facultative.
3. Pour Front PP/PROD et Admin, faire correspondre la version du tag à `package.json` et aux deux entrées de `package-lock.json` (`version` et `packages[""].version`), sous `dashboard/` pour Admin. Le tag DEV Front indique le numéro d’issue. Le Back ne compare pas le tag à `package.json`. Pour tout build Front, vérifier aussi `versionName` dans `android/app/build.gradle` et augmenter `versionCode` à chaque changement de version ou distribution Android.

Dans le dépôt choisi, remplacer le tag ci-dessous par **un seul** exemple adapté. Vérifier la branche, l’absence de modifications et le commit. Si le tag existe déjà sur GitHub, arrêter. Ne jamais le déplacer ou le supprimer.

```sh
git status --short --branch
git fetch origin --tags
git pull --ff-only
commit=$(git rev-parse HEAD)
git log -1 --oneline "$commit"
tag=dev-228-rc1
git ls-remote --tags origin "refs/tags/$tag"
```

**Publication uniquement après accord.** La commande suivante crée le tag local puis le pousse si la création a réussi. Ne pas l’exécuter pour une répétition.

```sh
git tag "$tag" "$commit" && git push origin "refs/tags/$tag"
```

## Suivre la livraison

Dans **Actions**, ouvrir l’exécution du tag. **Verify tag** contrôle la référence, **Tests / quality** vérifie le code et **Build Docker** prépare l’image. Dans le résumé et les journaux de **Execute Plan**, comparer la cible, le commit et l’image avec la version attendue. Pour le Back, examiner aussi les clients compatibles, les migrations, la sauvegarde et le repli.

Pour la PP Front, Vercel reçoit les fichiers compilés. Retrouver leur identifiant sous **Build Docker → Save the compiled PP site**. GitHub conserve cet artefact un jour.

- La **DEV** passe automatiquement à **Execute Apply** si le plan réussit. La **PP du Front** suit la même règle. Vérifier la cible avant de pousser.
- **PROD simulée** attend une confirmation. Si tout correspond, ouvrir **Review deployments** → **prod** pour une livraison Admin ou **prod-simulation** pour les autres dépôts → **Approve and deploy**. En cas de doute, refuser. Aucune PROD n’est publiée.
- **Évolution commune** — livrer d’abord une API compatible avec les interfaces en service et les mobiles installés. Vérifier cette API, puis livrer séparément les interfaces qui en ont besoin. Si une interface échoue, contrôler ce qui est resté en service avant de choisir un repli.

## Identifier la version servie

Dans le ticket GitHub, noter date, dépôt, cible, lien Actions, tag, commit, identifiant d’image ou d’artefact, version précédente, version observée et résultats avant/après. Distinguer **simulation**, **vérifiée sur le site** et **inconnue**. Une réussite CI seule ne démontre pas la version servie.

| Où regarder | Contrôle à faire |
| --- | --- |
| Front | Recharger le site, passer la protection Vercel en PP. Lire la version sous la déconnexion ou dans `meta[name="application-version"]`. Rapprocher le déploiement Vercel du commit et du journal `[web]` pour distinguer deux essais de même version. Ouvrir la liste puis une fiche. |
| Back | Relever chez l’hébergeur le commit actif et, si disponible, l’empreinte de l’image. Comparer au résumé Actions. `GET /api/health` vérifie la disponibilité uniquement. Tester `/api/student-profiles` depuis le Front DEV et PP, l’origine CORS de chaque site et `/api/auth/me` avec un compte fictif. |
| Admin | Dans **Execute Plan**, relever le commit commun et les deux images. Dans **Execute Apply**, vérifier les lignes `Admin dashboard`, `Admin server` et `Delivered`. Pour la DEV publiée, contrôler l’alias Vercel et la connexion sur la [DEV protégée](https://epolia-admin-dev-sabristis-projects.vercel.app/administration/connexion). |

### Livrer une version Admin

Dans la branche de release, modifier le champ `version` de `dashboard/package.json` et les deux champs du projet dans `dashboard/package-lock.json` (à la racine et sous `packages[""]`). Laisser les versions des dépendances intactes. Par exemple, `1.0.0` correspond aux tags `dev-v1.0.0-rc0` et `v1.0.0`.

Le site et son serveur partagent une version et une seule adresse par environnement. Il n’y a pas de PP Admin. Le push d’une branche ou la fusion d’une PR ne publie pas l’Admin. Après les contrôles, revenir sur `main` et vérifier le commit attendu avec `git pull --ff-only origin main` puis `git log -1 --oneline`.

#### DEV automatique

Depuis la racine du dépôt Admin et uniquement pour une publication convenue, choisir le prochain numéro de candidat libre. Exemple pour la version 1.0.0 du tableau de bord.

```bash
git checkout main
git pull --ff-only origin main
git log -1 --oneline
git ls-remote --tags origin 'refs/tags/dev-v1.0.0-*'
git tag dev-v1.0.0-rc0
git push origin dev-v1.0.0-rc0
```

1. **Verify tag** contrôle un nouveau tag protégé sur la révision de `main`. **Tests / quality** vérifie notamment les migrations sur une base jetable. **Build Docker** compile les deux images de contrôle sur le runner.
2. **Execute Plan** affiche la cible, la version, les deux images, les migrations et le commit commun.
3. **Execute Apply** reprend automatiquement les contrôles et prépare l’archive de ce commit. Un accès Vercel temporaire, propre au projet `epolia-admin-dev`, autorise la création d’une Preview et l’affectation de l’adresse. Vercel compile l’archive, vérifie le démarrage du serveur et reçoit uniquement les paramètres de version en plus des réglages DEV déjà présents. Les images Docker de contrôle restent dans GitHub Actions.
4. La bascule exige la bonne révision, le bon projet, une Preview prête et protégée, une adresse inchangée pendant la compilation et un schéma compatible. Dans [Admin DEV](https://epolia-admin-dev-sabristis-projects.vercel.app/), contrôler la connexion, la version en bas du menu (`v1.0.0`) et les fonctions attendues. Pour distinguer deux candidates, vérifier le tag complet et le commit dans le résumé d’Execute Apply sur GitHub Actions. Une fenêtre privée doit demander une authentification Vercel.

Si le schéma ou les migrations ont changé, la publication s’arrête. Examiner le changement et préparer une procédure validée avant toute intervention sur la base. Si une vérification échoue, contrôler la cible effective de l’adresse dans Vercel et comparer son commit au résumé. Ne pas rejouer une ancienne publication. **Rollback** reste une simulation. Pour un vrai retour DEV, après accord et contrôle de compatibilité des migrations, réaffecter uniquement l’adresse à la Preview précédente vérifiée avec `vercel alias set URL_PRECEDENTE epolia-admin-dev-sabristis-projects.vercel.app`. Tester la connexion et la version servie. Conserver les données.

<details>
<summary>Vérifier la configuration de la DEV hébergée</summary>

- Sur Vercel Preview, `api/handler.mjs` attend `ADMIN_ENV=dev`. Le serveur utilise `BUSINESS_API_URL=https://epolia-api-dev.onrender.com` et la référence Supabase Admin DEV. Conserver `ADMIN_DATABASE_URL` (rôle `admin_runtime`, port 6543) et `ADMIN_FACTOR_KEY` côté serveur. Les comptes existants ont besoin de la même clé de double authentification.
- Pour les migrations autorisées, réserver `server/.env.migrate` au responsable avec le même projet et `ADMIN_MIGRATION_URL` (rôle `admin_migrator`, port 5432). Depuis `server/`, contrôler `node --env-file=.env.migrate node_modules/prisma/build/index.js migrate status` avant et après intervention. Les deux connexions vérifient le [certificat Supabase](server/prisma/supabase-ca.crt). Vérifier son renouvellement avant le 26 avril 2031.
- Après connexion à Vercel, vérifier `/api/health` (200) et `/api/admin/session` sans session Admin (401). Suivre la [procédure des dossiers](docs/bascule-comptes-admin.md#vérifier-un-dossier) pour les habilitations et le raccordement signé.

</details>

#### PROD fermée

Une fois la candidate validée, vérifier que le commit de `main` est toujours celui du tag DEV. Avec l’accord de publication, utiliser la candidate validée comme référence. Exemple avec la première candidate en simulation.

```bash
git tag v1.0.0 dev-v1.0.0-rc0
git push origin v1.0.0
```

Le tag stable déclenche les mêmes étapes jusqu’à **Execute Plan**. **Execute Apply** attend la validation de Sabrina sur **prod** à chaque exécution. Le projet Vercel `epolia-admin` reste vide, sans base. La confirmation exécute uniquement la simulation. Avant l’ouverture, prévoir une base indépendante, la configuration du serveur et des clés propres à la PROD, la validation des sauvegardes et du retour arrière puis une décision explicite de mise en service. Ne jamais copier les accès DEV.

GitHub utilise les environnements **dev** et **prod**, chacun avec `VERCEL_PROJECT_ID` et `VERCEL_ORG_ID`. Les règles d’accès temporaire Vercel ciblent uniquement le workflow Deployment du dépôt Admin, les événements de push de tags et l’environnement correspondant. Aucun jeton Vercel permanent dans GitHub. Les essais de rollback conservent **prod-simulation**.

**Compatibilité du Back.** Le plan lit `requiredApiCapabilities` dans le [serveur Admin](server/package.json) du commit testé et le compare aux [réponses fictives DEV et PROD](server/tests/fixtures/business-api.json). Modifier les besoins uniquement quand le serveur utilise une nouvelle fonction du Back. Le contrôle bloque une déclaration absente, une fonction manquante, une DEV indisponible ou une sauvegarde PROD non validée. Il reste simulé et ne vérifie pas Render.

## Préparer le rollback

**Incident réel en ligne** — relever l’impact et la version servie, conserver les preuves et faire valider un correctif ou une intervention chez l’hébergeur. **Tous les rollbacks sont simulés**. Même si `Restored` apparaît, le site en ligne reste inchangé.

Ouvrir **Actions → Rollback** dans le dépôt concerné, même si le tag stable a été créé sans PR. Accès directs au [Back](https://github.com/SabSab93/epolia-back/actions/workflows/rollback.yml), au [Front](https://github.com/SabSab93/epolia-front/actions/workflows/rollback.yml) et à l’[Admin](https://github.com/SabSab93/epolia/actions/workflows/rollback.yml).

Il faut des droits d’écriture et deux versions vérifiables de la même cible, avec des commits distincts. Actions détermine la version active et la précédente à partir des livraisons réussies. Chercher les étapes `Delivered` dans **Execute Apply**. Un tag seul ne suffit pas. La version précédente doit être un ancêtre de la version active.

**Pour l’Admin**, les livraisons et retours manuels partagent une file par environnement. La DEV et la PROD restent indépendantes. En urgence, vérifier les exécutions en attente et annuler toute livraison qui ne doit plus partir, notamment une PROD en attente d’approbation. Ne pas approuver une livraison pour débloquer le rollback.

La preuve `Delivered` contient une empreinte commune des deux images et des migrations en DEV et PROD. Le contrôle **Check Admin migrations** bloque le retour si les historiques de migrations diffèrent ou manquent. Dans ce cas, conserver les données et préparer une correction compatible. Comparer les lignes des deux livraisons avant confirmation.

1. Choisir le dépôt concerné. En PP, seul le Front est concerné. Si plusieurs composants doivent revenir, rétablir les clients compatibles avant le serveur. Le Back `test` dessert le Front DEV et PP ainsi que l’Admin DEV.
2. Si vous préférez passer par la PR de release active, copier l’identifiant de livraison du commentaire **Rollback** avant d’ouvrir son lien. Le clic seul ne lance rien. Dans **Run workflow**, sélectionner la branche `main` et choisir le parcours.
   - **PROD simulée depuis Actions, avec ou sans PR** — choisir `prod`. Laisser **Delivery ID** et **Confirmation** vides. Aucun tag à saisir ni à créer.
   - **PROD simulée depuis le raccourci d’une PR** — choisir `prod`, coller l’identifiant de livraison dans **Delivery ID** et laisser **Confirmation** vide. Ne pas saisir le numéro de PR.
   - **DEV (tous les dépôts) ou PP (Front uniquement)** — choisir `dev` pour l’Admin, `test` pour le Back, `dev` ou `pp` pour le Front. Laisser **Delivery ID** et **Confirmation** vides.
3. Lancer **Run workflow** puis lire **Execute Plan**. En PROD, vérifier la mention `Direct Actions run` ou le numéro de la PR attendue. Comparer `Active` et `Restore`, les empreintes, les commits du lien **Review** et la compatibilité des clients. Arrêter si les preuves manquent, si une fonction requise disparaît ou si l’historique des migrations Prisma diffère.
4. Confirmer le plan. Le workflow revérifie les droits et le plan avant la bascule simulée.
   - **DEV (tous les dépôts) ou PP (Front uniquement)** — relancer **Run workflow** avec le même compte, sur `main`, pour la même cible et coller le code du plan dans **Confirmation**.
   - **PROD simulée** — dans cette même exécution, ouvrir **Review deployments → prod-simulation → Approve and deploy**. Si la livraison ou le plan a changé, ne pas confirmer et repartir d’un nouveau plan.
5. Vérifier `Restored` dans **Execute Apply** et consigner le résultat simulé. Aucun autre rollback de cette cible n’est possible avant une nouvelle livraison réussie.

**Lien absent ou périmé.** Seule la PR de release active du même dépôt `release/vX.Y.Z` vers `main`, hors brouillon, ouverte ou fusionnée, peut recevoir le raccourci. Le commit de fusion est admis pour Back et Admin. Aucun lien dans une PR de fonctionnalité. Un identifiant périmé bloque l’opération, même si l’ancien commentaire reste visible. Ouvrir directement **Actions → Rollback** et lancer un nouveau plan avec les champs vides. Ne jamais utiliser **Re-run jobs** pour un rollback.

## Réagir à un échec

- **Tag, tests ou plan refusés** — ouvrir la première étape rouge. Corriger le code sur une branche et choisir un nouveau tag après validation. Pour un incident temporaire de livraison par tag, utiliser **Re-run jobs → Re-run all jobs** sur la même exécution après correction et accord. Relire le plan.
- **PP Front bloquée par CORS** — laisser [`pp-v0.1.0-rc0`](https://github.com/SabSab93/epolia-front/actions/runs/51346465908) en attente. Mélissa doit autoriser `https://epolia-pp.vercel.app` dans `CORS_ORIGIN` sur Render DEV en conservant les origines existantes. Après validation, relancer tous les jobs du même tag si aucune PP plus récente n’a réussi. [Ce workflow historique](https://github.com/SabSab93/epolia-front/blob/f7a057457e24f11dc485c2d696b784205b22e6a9/.github/workflows/web-release.yml) ne produira pas de preuve `Delivered`, même après une relance réussie.
- **Rollback Front DEV ou PP bloqué** — le plan et la confirmation font de vraies lectures de santé, de liste et de CORS sur l’API DEV. Après correction, repartir de **Run workflow** sans code. Si un contrôle après intervention échoue, conserver les preuves, noter toute version inconnue et arrêter.
- **Base ou mobile incompatible** — ne jamais inverser automatiquement une migration Prisma, réinitialiser une base partagée ni restaurer par-dessus des données. Préparer un correctif compatible et tester la restauration dans une base neuve isolée. Garder l’API compatible avec les applications installées et préparer un build correctif. Un rollback web ne change rien sur les téléphones.

## Tester dans GitHub Actions sans publier de tag

Ouvrir **Rollback Test** dans le [Back](https://github.com/SabSab93/epolia-back/actions/workflows/rollback-rehearsal.yml), le [Front](https://github.com/SabSab93/epolia-front/actions/workflows/rollback-rehearsal.yml) ou l’[Admin](https://github.com/SabSab93/epolia/actions/workflows/rollback-rehearsal.yml). Cet exercice utilise deux versions fictives et le moteur du rollback. Il ne consulte aucun hébergeur et ne compte pas comme une livraison.

1. Choisir **Run workflow** et garder `main`. Si le formulaire demande une cible, **Delivery ID** ou **Confirmation**, revenir à **Rollback Test**. L’exercice ne demande aucun autre champ.
2. Lancer l’exercice. Dans **Execute Plan**, vérifier le dépôt, la version active `v0.2.0`, la version de repli `v0.1.0` et les compatibilités. Les commits et les images sont fictifs.
3. Vérifier le titre **Rollback Test / v0.2.0 to v0.1.0** et la mention **Fictional versions only** dans le résumé. Dans **Review deployments**, sélectionner uniquement **prod-simulation**, puis **Approve and deploy** pour autoriser le test. La confirmation GitHub est réelle. Le test ne crée ni tag ni déploiement.
4. Dans **Execute Apply (manual approval)**, vérifier `Restored v0.1.0` et `Replay blocked`. Ces deux messages confirment la réussite. Le test compare la version, le commit et l’image au résultat attendu puis vérifie qu’un deuxième retour est refusé. Pour recommencer, lancer **Run workflow** à nouveau.

Sur les PR qui modifient ce circuit, **Execute Apply (simulated approval)** teste le refus sans accord puis simule un accord. L’étape de confirmation manuelle est alors ignorée. Si une étape échoue, lire son journal avant de relancer. Pour revenir à une livraison de l’historique GitHub, utiliser [Rollback](#préparer-le-rollback).

## Répétitions locales

Depuis la racine du [Back](https://github.com/SabSab93/epolia-back), dépendances installées, exécuter sur données fictives. Les tests Git utilisent des dépôts temporaires.

```sh
node scripts/simulate-client-release.mjs test DEV 0.2.0
node scripts/simulate-client-release.mjs test Admin 0.2.0
node scripts/simulate-pp-check.mjs Front 0.2.0
npm test -- --runInBand tests/ci/api-deployment-plan.spec.ts tests/ci/rollback.spec.ts
node --test tests/ci/release-rollback.test.mjs
node scripts/simulate-rollback.mjs start
```

Copier l’identifiant de session affiché. Le premier plan doit refuser le retour de l’API, car le Front utilise encore les filtres.

```sh
session=remplacer-par-identifiant
node scripts/simulate-rollback.mjs plan "$session" api-test
node scripts/simulate-rollback.mjs plan "$session" front-dev
```

Après lecture, copier la commande `apply` avec son code affiché pour `front-dev`. Refaire le plan `api-test` et confirmer séparément. Relancer `node scripts/simulate-rollback.mjs check "$session" api-test` pour vérifier sans redéployer. Les rapports restent dans `.cache/rollback/` et `.cache/pp-checks/`. Avec PostgreSQL 14 local, `bash tests/integration/rehearse-restore.sh` teste une restauration séparée sans accès à Supabase.

### Résultats du sprint 6

Versions observées **en simulation** le 23 décembre 2026. Chaque scénario part de son propre état fictif. Voir les [tests de livraison](https://github.com/SabSab93/epolia-back/blob/0bfcf5009eee5f27b969df755accebb46b827745/tests/ci/api-deployment-plan.spec.ts) et la [CI du rollback](https://github.com/SabSab93/epolia-back/actions/runs/51352645628).

| Essai | Résultat et blocage vérifié |
| --- | --- |
| Front seul | DEV `0.1.0` → `0.2.0`, API `v0.0.1-rc0`, Front PP et Admin DEV `0.1.0`. La PROD fictive refuse `0.2.0` faute de `directory.map` et garde `0.1.0`. |
| Back seul | `v0.0.1-rc0` → `test-223-rc0`, image candidate vérifiée, interfaces `0.1.0` inchangées. Une migration non revue bloque le plan. |
| Admin seul | `0.1.0` → `0.2.0`, Front DEV et PP `0.1.0`, API `v0.0.1-rc0`. La recette du Front PP en `0.2.0` réussit séparément. |
| Évolution coordonnée | Front DEV `0.3.0` refusé avant l’API `test-223-rc0`, accepté après vérification. Si l’interface échoue, l’API vérifiée reste en place avec le Front `0.1.0`. |
| Incident HTTP 500 | Retour API bloqué par `directory.filters`. Front DEV `0.3.0` → `0.1.0`, puis API `v0.0.2-rc0` → `v0.0.1-rc0`. Contrôles réussis sur la santé de l’API, la liste, le compte, le Front (DEV et PP) et l’Admin (DEV). Une archive vide est refusée et la restauration isolée conserve les données plus récentes de la source. |
| [PROD depuis Actions sans PR](https://github.com/SabSab93/epolia-back/actions/runs/51359679269) | Dans chacun des trois dépôts simulés, `v0.2.0` → `v0.1.0` après validation manuelle. Refus sans approbation ou si une autre livraison intervient après le plan. Les réponses GitHub sont fictives. |

## Avant toute activation réelle

- Valider le budget, l’hébergement, les accès et les approbateurs. Relier l’inventaire aux versions effectivement servies, conserver des artefacts récupérables et vérifier les sauvegardes et la restauration isolée. Tester sur une release autorisée le commentaire, son retrait et la confirmation. La compatibilité actuelle repose sur des données fictives.
- Répéter la première publication par tag du [serveur Admin](https://github.com/SabSab93/epolia/issues/32), puis [tester la continuité des accès internes](https://github.com/SabSab93/epolia/issues/31) sans transférer automatiquement de droits. Valider les configurations et les parcours PROD avant ouverture.
- Laisser GA4 et la collecte UTM désactivés. Avant toute collecte, valider les objectifs, les paramètres autorisés (`utm_source`, `utm_medium`, `utm_campaign`), l’absence de données personnelles dans les liens, l’information et les choix de consentement, les accès et la conservation. Séparer les essais des mesures réelles.
- Garder les preuves techniques dans GitHub et la [documentation CI/CD](https://github.com/SabSab93/epolia-doc/issues/4). Préparer séparément les notes publiques des stores avec les changements visibles par les utilisateurs, sans identifiants internes, secrets ni journaux.

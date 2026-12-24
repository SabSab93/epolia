# Suivre l’équipe dans Epolia Admin

La version se lit en bas du menu, y compris sur mobile une fois le menu ouvert. Une version par tag affiche par exemple `DEV · dev-v0.1.0-rc0` ou `PROD · v0.1.0`. Sur une DEV publiée depuis main, la version du projet est suivie des sept premiers caractères du commit quand il est fourni. Le serveur et le tableau de bord sont livrés ensemble.

## Gestion de projet

Les comptes **Projet** ou **Accès complet** ouvrent **Suivi des sprints**. Choisir le sprint, filtrer par statut, chercher un titre ou un numéro, puis suivre le lien vers GitHub. La liste affiche aussi les fiches de sprint et les parents. Le graphique et le compteur de travail les excluent pour éviter les doubles comptes.

- L’avancement donne les tickets du sprint actuellement en Done, même si la clôture est tardive.
- Le graphique compte les dernières clôtures GitHub des tickets Done sur les jours de chaque période, heure de Paris. Un ticket commencé au sprint 4 et clôturé au sprint 5 reste dans la liste du sprint 4 et alimente la barre du sprint 5. Les jours entre deux sprints sont hors graphique. Une réouverture peut donc modifier le prochain relevé.
- Le débit compte les tickets acceptés pendant la période. La tenue de l’engagement indique quelle part de la liste de départ a été acceptée pendant la période. La vélocité additionne leurs points sur l’ensemble des tickets acceptés, reports compris. Ces mesures nécessitent des validations datées. Comparer les périodes complètes, avec des règles d’estimation stables. Ne pas en déduire une note individuelle.
- Sans liste de départ, le nombre de tickets créés après le premier jour donne une indication minimale des ajouts. Un ticket existant peut aussi avoir été ajouté en cours de route.

### Relire un sprint et préparer son bilan

Le détail présente les clôtures avant, pendant et après la période, puis les tickets encore ouverts. Un clic sur une catégorie filtre les tickets. Le repère `J+2` correspond à deux jours calendaires après la fin du sprint, heure de Paris. Les parents, fiches de sprint, doublons et tickets abandonnés sont exclus du calcul. Le tableau utilise les cartes et leurs statuts disponibles à la lecture. Il ne reconstitue pas les déplacements ou réouvertures passés.

Les bilans écrits des sprints 1, 2, 4 et 5 sont résumés séparément, avec un lien vers le commentaire d’origine. Ce sont des relevés datés. Le cinquième est partiel. Pour ajouter une nouvelle référence vérifiée, renseigner la période, le commentaire et son résumé dans [report.ts](../dashboard/src/domains/project/report.ts). L’absence de bilan ne vaut jamais confirmation d’un sprint tenu.

1. Choisir le sprint. Son nom reste dans le lien entre le suivi et les livraisons.
2. Examiner les rattrapages et les tickets ouverts. Comparer les chiffres courants aux engagements écrits.
3. Ouvrir **Préparer le bilan de fin de sprint**. Avant l’échéance, le texte est provisoire. Le texte couvre le sprint entier, indépendamment des filtres.
4. Copier, relire et compléter le texte avec les causes des retards et les actions décidées. Suivre **Ouvrir la fiche du sprint** puis coller le commentaire dans GitHub. L’Admin ne publie rien.

## Actualiser les données

La route `GET /api/admin/project` vérifie les droits à chaque lecture. Le navigateur ne reçoit aucun identifiant de connexion GitHub. La lecture se fait à l’ouverture de **Suivi des sprints** ou **Livraisons DORA**, au retour sur l’onglet et toutes les cinq minutes tant que la page reste visible. **Actualiser** permet une lecture immédiate. Si deux consultations arrivent ensemble sur le même serveur, elles partagent la requête en cours.

**GitHub** suivi de l’heure de Paris indique une lecture réussie. En cas de panne, l’Admin conserve le dernier résultat complet disponible en mémoire. Si le serveur vient de redémarrer, il peut utiliser l’export privé daté. Un avertissement signale le secours et la date d’origine reste visible. En cas de retrait des droits, le serveur refuse la lecture et l’écran efface le tableau.

Le code interroge le [projet Epolia](https://github.com/users/SabSab93/projects/7). Les champs Sprint et Status, les issues, leur dernière clôture et les liens de parenté alimentent les calculs. La DEV et la future PROD liront la même source avec des accès indépendants. Les heures de lecture peuvent différer. Les comptes, les données étudiantes et les secrets restent séparés.

### Accès de lecture

Sur le projet personnel du compte GitHub, utiliser un [jeton classique](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-personal-access-token-classic) dédié pour un an, avec uniquement `read:project`. Ce droit couvre les projets accessibles au compte. Aucun droit d’écriture ou d’accès aux dépôts privés n’est nécessaire pour les quatre dépôts publics actuels.

Réserver `ADMIN_GITHUB_PROJECT_TOKEN` au serveur, comme secret de la Preview protégée du projet Vercel Admin DEV. Pour le renouveler, remplacer la valeur, redéployer la Preview, vérifier la source et la date avec un compte habilité avant de réattribuer l’adresse DEV, puis révoquer l’ancien accès. Ne jamais copier la valeur dans une PR ou dans le code du navigateur.

### Relevé manuel de secours

1. Pour un relevé manuel, exporter chaque sprint du [tableau GitHub](https://github.com/users/SabSab93/projects/7). Vérifier que le nombre de liens uniques correspond au total affiché. Recouper les identifiants, dates et parents avec les issues GitHub, puis les dates de sprint avec les fiches de planification.
2. Préparer hors du dépôt un JSON privé selon le type `Board` de [project.ts](../server/src/modules/project/project.ts). Utiliser `asOf` au format ISO avec fuseau, `sprints` avec titre, date de départ et durée en jours, et `issues` avec identifiant GitHub, titre, URL, sprint, statut, indicateur de parent et dates. Pour un statut inconnu, utiliser `null`. Ne pas inclure les personnes, descriptions ou commentaires.
3. Compresser le JSON en gzip et l’encoder en base64. Après accord, remplacer uniquement `ADMIN_PROJECT_SNAPSHOT` côté serveur sur la Preview Admin protégée. Reconstruire la Preview, vérifier les effectifs et les droits, puis rattacher l’adresse DEV. La date du relevé ne change jamais lors d’une simple consultation.

Les champs historiques facultatifs sont `commitment` (identifiants figés au départ), `acceptedAt` (instant de validation, `null` pour une non-validation attestée, champ absent si inconnu) et `points` (estimation comparable). La lecture GitHub seule ne produit pas cet historique. Avec un relevé complémentaire, les validations et estimations sont rapprochées par identifiant et URL. Les engagements et journaux sont repris uniquement si le nom, le début et la durée du sprint correspondent. Une absence de validation attestée dans un ancien relevé ne prouve rien après ce relevé.

## Livraisons DORA

Sélectionner un sprint et une application. **Activité GitHub** lit les dates d’ouverture et de fusion des PR des trois dépôts publics. Les barres comparent les effectifs et les délais médians par application. Une PR est comptée une seule fois à sa date de fusion, quel que soit le sprint d’ouverture. Les jours non travaillés restent dans la durée. Une lecture incomplète masque les chiffres du seul dépôt concerné. Aucun classement individuel.

**DORA** compare un indicateur à la fois sur les sprints couverts par un journal daté. Une mesure absente apparaît avec un tiret. Un journal contenant seulement des simulations ne permet pas de déduire une fréquence nulle. Seule la production réelle entre dans les [cinq indicateurs DORA](https://dora.dev/guides/dora-metrics/). L’environnement actuel est simulé. La DEV, la PP, les tests de retour arrière et les fusions de PR sont exclus.

Pour une période observée, le journal facultatif `production` du sprint sépare `Front`, `Back` et `Admin`. Le contrat `Deployment` est dans le même fichier serveur. Utiliser une liste vide uniquement pour un service observé sans déploiement. Omettre le journal quand la mesure manque. Fournir l’identifiant unique de chaque mise en ligne, ses commits datés, son état, l’heure de rétablissement éventuelle et la qualification des correctifs imprévus. Aucun journal de production n’est activé actuellement.

La fréquence est ramenée à sept jours observés. Le délai des commits et le rétablissement sont des médianes en heures. Les taux d’échec et de correctifs imprévus ont le même dénominateur, le nombre de déploiements distincts du service. Sans échec, il n’y a pas de temps de rétablissement mesurable.

## Essayer la campagne Instagram

1. Avec **Marketing** ou **Accès complet**, ouvrir **Campagne Instagram**. Tester l’accueil en navigation privée et vérifier que l’adresse conserve `utm_source=instagram`, `utm_medium=social` et `utm_campaign=lancement_epolia`. Cette adresse DEV est réservée aux essais. Ne pas la publier sur Instagram.
2. Choisir **Voir les visites**, puis 7 jours, 30 jours ou deux dates incluses. Le total et les barres utilisent la même période, aujourd’hui compris pour les périodes prédéfinies. « Indisponible » indique une mesure absente ou incomplète. Seul un zéro mesuré s’affiche comme zéro.
3. En DEV (`ADMIN_ENV=dev`), la compilation cible toujours [l’accueil Front DEV](https://epolia-dev.vercel.app/). Lors de la future compilation PROD (`ADMIN_ENV=prod`), définir `VITE_FRONT_PROD_ORIGIN` avec la seule origine HTTPS publique validée, sans chemin ni paramètres. Le workflow de simulation par tag lit la variable GitHub du même nom uniquement pour une cible PROD. Tant que la destination manque ou est invalide, aucun lien n’est proposé. Vérifier la destination avant toute publication. La configuration du lien n’active ni la PROD ni la mesure. La mesure nécessite une décision distincte sur le consentement, la propriété GA4 et l’activation côté Front. Aucun traceur n'est installé par le tableau de bord.
4. Après autorisation, sur une propriété réglée sur Europe/Paris, attribuer uniquement le droit de lecture des rapports à un compte de service. Réserver `ADMIN_GA4_PROPERTY_ID`, `ADMIN_GA4_CLIENT_EMAIL` et `ADMIN_GA4_PRIVATE_KEY` au serveur. Sans ces réglages, aucun appel à Google ne part.
5. Pour la recette, vérifier le refus de collecte, puis une session consentie depuis le lien définitif et une autre campagne de contrôle. Le rapport lit les [dimensions manuelles de session](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema) et les sessions par jour. Un jour manquant, des seuils de confidentialité ou un échantillonnage rendent le relevé indisponible. Ne pas interpréter le graphique comme un nombre de personnes ou de clics.

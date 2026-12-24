# Suivre l’équipe dans Epolia Admin

## Gestion de projet

Les comptes **Projet** ou **Accès complet** ouvrent **Suivi des sprints**. Choisir le sprint, filtrer par statut, chercher un titre ou un numéro, puis suivre le lien vers GitHub. La liste affiche aussi les fiches de sprint et les parents. Le graphique et le compteur de travail les excluent pour éviter les doubles comptes.

- L’avancement donne les tickets du sprint actuellement en Done, même si la clôture est tardive.
- Le graphique compte les dernières clôtures GitHub des tickets Done sur les jours de chaque période, heure de Paris. Un ticket commencé au sprint 4 et clôturé au sprint 5 reste dans la liste du sprint 4 et alimente la barre du sprint 5. Les jours entre deux sprints sont hors graphique. Une réouverture peut donc modifier le prochain relevé.
- Le débit compte les tickets acceptés pendant la période. La tenue de l’engagement indique quelle part de la liste de départ a été acceptée pendant la période. La vélocité additionne leurs points sur l’ensemble des tickets acceptés, reports compris. Ces mesures nécessitent des validations datées. Comparer les périodes complètes, avec des règles d’estimation stables. Ne pas en déduire une note individuelle.
- Sans liste de départ, le nombre de tickets créés après le premier jour donne une indication minimale des ajouts. Un ticket existant peut aussi avoir été ajouté en cours de route.

## Actualiser les données

La route `GET /api/admin/project` vérifie les droits à chaque lecture. Le navigateur ne reçoit aucun identifiant de connexion GitHub. Le bouton **Actualiser** relit la source configurée sur le serveur.

1. Pour un relevé manuel, exporter chaque sprint du [tableau GitHub](https://github.com/users/SabSab93/projects/7). Vérifier que le nombre de liens uniques correspond au total affiché. Recouper les identifiants, dates et parents avec les issues GitHub, puis les dates de sprint avec les fiches de planification.
2. Préparer hors du dépôt un JSON privé selon le type `Board` de [project.ts](../server/src/modules/project/project.ts). Utiliser `asOf` au format ISO avec fuseau, `sprints` avec titre, date de départ et durée en jours, et `issues` avec identifiant GitHub, titre, URL, sprint, statut, indicateur de parent et dates. Pour un statut inconnu, utiliser `null`. Ne pas inclure les personnes, descriptions ou commentaires.
3. Compresser le JSON en gzip et l’encoder en base64. Après accord, remplacer uniquement `ADMIN_PROJECT_SNAPSHOT` côté serveur sur la Preview Admin protégée. Reconstruire la Preview, vérifier les effectifs et les droits, puis rattacher l’adresse DEV. La date du relevé ne change jamais lors d’une simple consultation.
4. Pour la lecture automatique, après autorisation, réserver `ADMIN_GITHUB_PROJECT_TOKEN` au serveur. Limiter les droits à la lecture du projet utilisateur 7 et de ses issues. Le serveur lit les pages GitHub à la demande. Une erreur de lecture déclenche un avertissement avec le relevé de secours daté, ou une indisponibilité si aucun relevé n’est exploitable.

Les champs historiques facultatifs sont `commitment` (identifiants figés au départ), `acceptedAt` (instant de validation, `null` pour une non-validation attestée, champ absent si inconnu) et `points` (estimation comparable). La lecture GitHub seule ne produit pas cet historique.

## Livraisons DORA

Sélectionner un sprint et une application. Seule la production réelle entre dans les [cinq indicateurs DORA](https://dora.dev/guides/dora-metrics/). L’environnement actuel est simulé. La DEV, la PP, les tests de retour arrière et les fusions de PR sont exclus.

Pour une période observée, le journal facultatif `production` du sprint sépare `Front`, `Back` et `Admin`. Le contrat `Deployment` est dans le même fichier serveur. Utiliser une liste vide uniquement pour un service observé sans déploiement. Omettre le journal quand la mesure manque. Fournir l’identifiant unique de chaque mise en ligne, ses commits datés, son état, l’heure de rétablissement éventuelle et la qualification des correctifs imprévus. Aucun journal de production n’est activé actuellement.

La fréquence est ramenée à sept jours observés. Le délai des commits et le rétablissement sont des médianes en heures. Les taux d’échec et de correctifs imprévus ont le même dénominateur, le nombre de déploiements distincts du service. Sans échec, il n’y a pas de temps de rétablissement mesurable.

## Essayer la campagne Instagram

1. Avec **Marketing** ou **Accès complet**, ouvrir **Campagne Instagram**. Tester l’accueil en navigation privée et vérifier que l’adresse conserve `utm_source=instagram`, `utm_medium=social` et `utm_campaign=lancement_epolia`. Cette adresse DEV est réservée aux essais. Ne pas la publier sur Instagram.
2. Choisir **Voir les visites**, puis 7 jours, 30 jours ou deux dates incluses. Le total et les barres utilisent la même période, aujourd’hui compris pour les périodes prédéfinies. « Indisponible » indique une mesure absente ou incomplète. Seul un zéro mesuré s’affiche comme zéro.
3. Avant de publier, faire confirmer l’accueil public, remplacer l’origine DEV du lien et vérifier sa destination sans connexion. La mesure nécessite une décision distincte sur le consentement, la propriété GA4 et l’activation côté Front. Aucun traceur n'est installé par le tableau de bord.
4. Après autorisation, sur une propriété réglée sur Europe/Paris, attribuer uniquement le droit de lecture des rapports à un compte de service. Réserver `ADMIN_GA4_PROPERTY_ID`, `ADMIN_GA4_CLIENT_EMAIL` et `ADMIN_GA4_PRIVATE_KEY` au serveur. Sans ces réglages, aucun appel à Google ne part.
5. Pour la recette, vérifier le refus de collecte, puis une session consentie depuis le lien définitif et une autre campagne de contrôle. Le rapport lit les [dimensions manuelles de session](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema) et les sessions par jour. Un jour manquant, des seuils de confidentialité ou un échantillonnage rendent le relevé indisponible. Ne pas interpréter le graphique comme un nombre de personnes ou de clics.

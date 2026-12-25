# Pilotage de l’équipe

## Suivre un sprint

Avec **Projet** ou **Accès complet**, ouvrir **Gestion de projet → Suivi des sprints**. Choisir le sprint puis un statut ou un numéro de ticket. Les fiches de sprint et les parents restent dans la liste mais sont exclus du calcul.

- **Avancement** indique les tickets du sprint en Done aujourd’hui, même si la clôture est tardive.
- **Clôtures** regroupe les dernières clôtures par date, heure de Paris. Un ticket du sprint 4 terminé au sprint 5 reste dans la liste du sprint 4 et alimente la barre du sprint 5. Les jours entre sprints restent hors graphique.
- **Bilan** sépare le travail terminé à temps, le rattrapage et les tickets ouverts. `J+2` signifie deux jours calendaires après l’échéance.

Pour préparer le commentaire GitHub, ouvrir **Préparer le bilan de fin de sprint**. Le texte couvre tout le sprint. Le compléter avec les causes des retards et les décisions, puis le publier soi-même sur la fiche. Les [bilans précédents](../dashboard/src/domains/project/report.ts) restent des relevés datés.

## Vérifier les chiffres

Le [tableau GitHub](https://github.com/users/SabSab93/projects/7) est relu à l’ouverture, au retour sur l’onglet et toutes les cinq minutes si la page est visible. **Actualiser** force une lecture. En cas de panne, vérifier la date du dernier résultat ou de l’export de secours. Une donnée absente s’affiche comme indisponible.

Le débit compte les tickets acceptés pendant la période. La tenue de l’engagement exige la liste initiale. La vélocité exige aussi des points comparables. Les seules dates GitHub ne permettent pas de reconstituer ces validations.

## Vérifier une livraison

Dans **Gestion de projet → Livraisons DORA**, choisir un sprint puis une application. L’Admin est sélectionné à l’ouverture. La DEV et la PROD consultent le même tableau et le même historique.

- **Activité GitHub** regroupe les PR par date de fusion et mesure le délai depuis leur ouverture.
- **Production Admin** affiche les versions stables publiées après validation de **Execute Apply**. Cliquer sur la version pour vérifier son exécution dans GitHub Actions. Le sprint dépend de l’heure de publication à Paris.
- **Fréquence** indique la moyenne hebdomadaire des publications. **Délai** indique la médiane entre les commits et leur première publication. Si l’historique des commits est incomplet, le délai reste indisponible.
- Les **indicateurs d’incident** nécessitent un relevé des pannes, rétablissements et correctifs. Un déploiement réussi ne prouve pas l’absence d’incident.

La DEV, la PP et les simulations sont exclues. Pour le Front et le Back, les fusions sont visibles. Les mesures DORA nécessitent un journal de production vérifié pour chaque application.

## Tester Instagram

Avec **Marketing** ou **Accès complet**, ouvrir **Campagne Instagram**. Tester le lien vers l’accueil DEV en navigation privée. Vérifier `utm_source=instagram`, `utm_medium=social` et `utm_campaign=lancement_epolia`. Garder ce lien pour les essais.

**Voir les visites** compte les sessions sur la période choisie. Sans mesure autorisée ni données complètes, le graphique reste indisponible. En PROD, le bouton de copie reste bloqué tant que `VITE_FRONT_PROD_ORIGIN` ne contient pas l’origine HTTPS publique validée.

<details>
<summary>Reprendre la configuration des indicateurs</summary>

- **GitHub.** Réserver `ADMIN_GITHUB_PROJECT_TOKEN` au serveur, avec le seul droit `read:project` pour un an. Utiliser une clé distincte par environnement. Au renouvellement, vérifier « Synchronisé avec GitHub » et la date sur le site concerné avant de révoquer l’ancien accès.
- **Secours.** Préparer hors du dépôt un export privé conforme à [Board](../server/src/modules/project/project.models.ts) avec `asOf`, `sprints` et `issues`. Vérifier les totaux et exclure les données personnelles. Compresser le JSON en gzip, encoder en base64 et réserver `ADMIN_PROJECT_SNAPSHOT` au serveur. L’historique facultatif utilise `commitment`, `acceptedAt` et `points`. N’ajouter `production` que pour les services réellement observés.
- **Analytics.** Le lien seul n’active aucune collecte. Après validation du consentement et de la propriété GA4, réserver `ADMIN_GA4_PROPERTY_ID`, `ADMIN_GA4_CLIENT_EMAIL` et `ADMIN_GA4_PRIVATE_KEY` au serveur avec un accès en lecture. Vérifier le refus puis une visite consentie sur la campagne définitive.

</details>

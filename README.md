# Epolia

Ce dépôt réunit le pilotage du projet, le tableau de bord Admin et le [guide des déploiements et des rollbacks](DEPLOIEMENTS.md) du Front, du Back et de l’Admin.

## Epolia Admin

[Ouvrir la DEV protégée](https://epolia-admin-dev-sabristis-projects.vercel.app/administration/connexion) · [Comprendre les connexions entre les applications](docs/serveur-admin.md)

Le [tableau de bord local](dashboard/README.md) affiche un sprint et des livrables de démonstration. Pour le démarrer depuis la racine du dépôt :

```sh
cd dashboard
npm ci
npm run dev
```

Voir aussi le [démarrage du serveur Admin](docs/serveur-admin.md).

## Repositories du projet

- `epolia-back` — API, logique métier, Prisma et PostgreSQL.
- `epolia-front` — application Epolia Android/iOS.
- `epolia-doc` — documentation technique Docusaurus.
- `epolia` — pilotage transversal et dashboard.

## Organisation du travail

Le suivi global est réalisé dans le **GitHub Project Epolia**.

- **Sprint** : itération de 2 semaines, transversale aux repositories.
- **Milestone** : objectif fonctionnel ou technique.
- **Issue** : unité de travail concrète, créée dans le repository concerné.
- **Status** : Todo, In Progress, Review, Done.
- **Pull Request** : implémentation et revue du travail.

Un sprint peut donc contenir simultanément des issues Backend, Frontend et Documentation.

## Sprints

Les sprints ne sont pas représentés par des issues dans ce repository. Ils sont gérés par le champ **Iteration / Sprint** du GitHub Project Epolia.

Le dashboard de pilotage pourra exploiter les données de GitHub afin de suivre notamment la progression des sprints, les issues terminées, la vélocité, les milestones et les Pull Requests.

## Architecture des repositories

```text
GitHub Project Epolia
        |
        +-- epolia-back
        +-- epolia-front
        +-- epolia-doc
        |
        +-- Sprint / Status / pilotage global

epolia
        |
        +-- dashboard
        +-- scripts d'agrégation GitHub
        +-- pilotage projet
```

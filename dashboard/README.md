# Tableau de bord Epolia Admin

Ce dossier contient l’interface d’administration d’Epolia, développée avec Vue.js et TypeScript. Elle permet à l’équipe de consulter et de traiter les dossiers selon ses droits d’accès.

Les étapes ci-dessous permettent de lancer l’interface seule. Pour démarrer également le serveur, suivez le [README d’Epolia Admin](../README.md).

## Prérequis

Avant de commencer, assurez-vous de disposer des éléments suivants.

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) 24 à partir de la version 24.15.0
- npm, inclus avec Node.js

## Installation

Si vous n’avez pas encore cloné le dépôt, exécutez la commande suivante.

```bash
git clone https://github.com/SabSab93/epolia.git epolia-admin
```

Accédez au dossier du tableau de bord et installez les dépendances.

```bash
cd epolia-admin/dashboard
npm ci
```

## Lancement de l’interface en local

Si Epolia Admin fonctionne déjà avec Docker, arrêtez-le pour libérer le port 5174. Lancez ensuite l’interface.

```bash
npm run dev
```

Le tableau de bord est accessible sur [http://127.0.0.1:5174](http://127.0.0.1:5174). La connexion nécessite un serveur Admin actif.

## Documentation technique

Pour plus d’informations sur le projet, sa configuration et les conventions de développement, référez-vous à la [documentation technique d’Epolia](https://github.com/SabSab93/epolia-doc).

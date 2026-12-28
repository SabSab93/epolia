# Epolia Admin

Epolia Admin est l’outil d’administration de l’équipe Epolia. Il permet de suivre le projet et de traiter les dossiers selon les droits de chaque membre.

Ce dépôt contient le tableau de bord développé avec Vue.js et le serveur Express qui gère les accès.

## Prérequis

Avant de commencer, assurez-vous de disposer des éléments suivants.

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) 24
- npm, inclus avec Node.js
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) avec Docker Compose

## Installation

Clonez le dépôt et accédez au dossier du projet.

```bash
git clone https://github.com/SabSab93/epolia.git epolia-admin
cd epolia-admin
```

Créez le fichier de configuration locale du serveur.

```bash
cp -n server/.envtemplate server/.env
```

## Lancement de l’application en local

Ouvrez Docker Desktop, puis lancez la commande suivante à la racine du projet. Docker Compose installe les dépendances et démarre le serveur et le tableau de bord.

```bash
npm run dev
```

Le tableau de bord est accessible sur [http://127.0.0.1:5174](http://127.0.0.1:5174).

La configuration par défaut permet d’afficher l’écran de connexion. Pour vous connecter, configurez l’accès à la base Admin DEV partagée dans `server/.env` en suivant la documentation technique.

## Documentation technique

Pour plus d’informations sur le projet, sa configuration et les conventions de développement, référez-vous à la [documentation technique d’Epolia](https://github.com/SabSab93/epolia-doc).

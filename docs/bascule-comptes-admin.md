# Répéter la bascule des comptes Admin

Le but est de confier les justificatifs au compte interne de chaque agent. Le compte public continue de fonctionner pour l’étudiant. Une adresse commune ne suffit jamais à donner des droits.

**La [#31](https://github.com/SabSab93/epolia/issues/31) couvre une répétition locale.** Aucun compte réel à saisir, aucune clé à récupérer. La mise en service demandera un accord distinct de Sabrina. La PROD reste simulée.

## Refaire le test sur le Mac

Placer le dépôt Admin et `epolia-back` côte à côte. Utiliser Node 24.21 et les commandes PostgreSQL 14 (`initdb`, `pg_ctl`, `createdb`, `psql`). Depuis la racine du dépôt Admin, préparer les dépendances lors de la première utilisation ou après leur mise à jour.

```sh
(cd ../epolia-back && npm ci && npm run prisma:generate)
(cd server && npm ci && npm run prisma:generate)
```

À chaque essai, recompiler le Back pour tester le code présent sur le Mac.

```sh
(cd ../epolia-back && npm run build) && bash server/tests/cutover/run.sh
```

Le script démarre PostgreSQL sur une adresse locale avec deux bases temporaires. Il ignore les fichiers `.env` et crée ses propres utilisateurs, clés et dossiers. Les pièces et le verdict antivirus sont fictifs. Il arrête PostgreSQL et retire son répertoire temporaire en fin d’essai, même si une vérification échoue.

**Résultat attendu** — Le test affiche `pass 1`, `fail 0` puis `server stopped`. Les refus 401 et 403 font partie du test. En cas d’échec, arrêter la préparation, vérifier la première assertion en erreur et les versions des deux dépôts, corriger puis reprendre depuis le début. GitHub Actions contrôle l’inventaire et les tests propres à l’Admin. Le scénario complet avec les deux serveurs se lance ici.

## Avant de fermer l’ancien accès

1. **Recenser.** Dans un support privé, relever les identifiants des comptes publics portant le rôle `ADMIN`, leur état et les identifiants autorisés par `STUDENT_VERIFICATION_REVIEWER_IDS`. Relever séparément les comptes actifs et les habilitations dans **Administration Epolia → Accès de l’équipe**. Ne copier aucun mot de passe, facteur de connexion, jeton ou lien d’invitation.
2. **Décider avec l’équipe.** Pour chaque identifiant public, faire confirmer l’identité de la personne, son identifiant interne ou la mention « aucun successeur », les droits approuvés et la personne qui valide. Un compte suspendu ou un accès retiré reste écarté. Bloquer la bascule si une ligne manque, si un identifiant est ambigu ou si les droits diffèrent. Aucune correspondance par e-mail.
3. **Vérifier les connexions.** Un responsable doit réussir une nouvelle connexion interne avec son mot de passe et son code à six chiffres, puis ouvrir **Accès de l’équipe**. Garder cet accès complet. Pour un nouvel agent, utiliser [l’invitation interne](serveur-admin.md#inviter-une-personne-en-dev) et choisir ses droits explicitement. Dans deux sessions distinctes, vérifier que l’étudiant et l’agent de même adresse restent connectés et ne peuvent pas échanger leurs identifiants de connexion.
4. **Comparer les décisions.** La répétition garde l’ancien Back disponible localement et démarre une deuxième instance pour le nouvel accès. Une décision historique conserve son auteur public dans `reviewed_by_user_id`. Sur un autre dossier, l’auteur interne figure dans `student_record_actions.actor_id`, avec le numéro de requête. Le champ public reste vide. Si un contrôle échoue, ne pas basculer.
5. **Après accord uniquement**, suivre la [procédure du Back](https://github.com/SabSab93/epolia-back/blob/main/STUDENT_VERIFICATION_DEPLOYMENT.md#avant-toute-bascule-dev) pour la sauvegarde, la migration préparée et les clés. Vider la liste historique avant d’activer l’accès signé. Contrôler que l’ancienne session publique et une nouvelle connexion ne peuvent plus traiter de justificatif. L’étudiant doit toujours pouvoir consulter son statut.

## Si le traitement tombe en panne

1. **Suspendre les décisions.** En cas de réponse interrompue, relire le dossier avant tout nouvel envoi. Après accord pour l’environnement concerné, retirer `ADMIN_RECORDS_PRIVATE_KEY` du serveur Admin puis `ADMIN_RECORDS_PUBLIC_KEY` du Back. Garder `STUDENT_VERIFICATION_REVIEWER_IDS` vide, y compris si une ancienne version de l’application est redéployée.
2. **Vérifier l’état sûr.** Le responsable peut gérer l’équipe. Les dossiers sont indisponibles pour lui (503). L’agent révoqué et l’ancien accès public restent bloqués. Conserver les décisions et leurs traces. Ne restaurer ni une ancienne liste d’habilitations ni une sauvegarde par-dessus les données. Ne jamais annuler une migration Prisma.
3. **Reprendre après correction et validation.** Vérifier les versions compatibles et les droits actuels, rétablir l’accès signé côté Back puis Admin et refaire les contrôles avec un dossier fictif. Vérifier que seules les personnes encore habilitées peuvent décider et que les auteurs historiques sont inchangés.

Cette procédure suspend uniquement le traitement des justificatifs. Les autres fonctions historiques du Back, comme les signalements et les prestations, restent à valider séparément.

# Comptes Admin et dossiers étudiants

## Se connecter

Le mot de passe et le code à six chiffres ouvrent une session de huit heures maximum dans ce navigateur. Actualiser la page ne prolonge pas ce délai. Sur un appareil partagé, clique sur **Se déconnecter** avant de partir.

La DEV et la PROD ont des comptes, des droits et des sessions séparés. Une invitation ou une modification en DEV ne donne aucun accès en PROD. Si ton application d’authentification affiche encore l’ancien nom, renomme cette entrée **Epolia** sans la supprimer.

## Inviter une personne en DEV

1. Vérifier que la personne peut ouvrir la [DEV protégée](https://epolia-admin-dev-sabristis-projects.vercel.app/administration/connexion). Si Vercel demande une autorisation, traiter sa demande avant l’invitation.
2. Avec **Accès complet**, ouvrir **Accès de l’équipe → Invitations → Inviter un membre**. Renseigner le prénom, le nom, l’adresse et les rubriques.
3. Vérifier le récapitulatif et transmettre le lien en privé. **Le lien est personnel, à usage unique et valable 24 h.** Un renouvellement remplace le précédent. Un lien généré sur le Mac ne fonctionne pas sur un autre appareil.
4. La personne choisit son mot de passe, scanne le dernier QR code et valide le code à six chiffres. Pour la première connexion, attendre le code suivant.

Dans **Membres et droits**, cumuler Projet, Marketing, Dossiers étudiants, Prestations et Signalements selon les besoins. Seul **Accès complet** permet de gérer l’équipe. Garder au moins une personne active avec ce droit. Le menu suit les habilitations et le serveur les vérifie à chaque opération.

## Vérifier un dossier

Le serveur Admin vérifie le compte interne, puis adresse la demande signée au Back étudiant. Le Back conserve le justificatif et la décision. Le Front étudiant lit le résultat auprès du Back. En l’absence de clé de signature, le traitement reste indisponible.

1. Essayer avec un dossier fictif dont le fichier a passé le contrôle antivirus. Dans **Administration Epolia → Dossiers étudiants**, seuls **Dossiers étudiants** et **Accès complet** permettent de consulter et de décider.
2. Vérifier la pièce et les dates avant d’approuver. Pour un refus, préciser le motif à l’étudiant.
3. Si la réponse est interrompue, choisir **Vérifier le dossier** avant de réessayer. Une seule décision doit être conservée. Contrôler le résultat côté étudiant.
4. Retirer le droit au compte de test et vérifier que l’accès direct est refusé. Un étudiant ayant la même adresse conserve son propre compte et ne peut pas traiter le dossier.

## Examiner une proposition de prestation

Avec **Prestations** ou **Accès complet**, ouvrir **Administration Epolia → Demandes de prestations**. Le serveur vérifie les droits à chaque lecture et décision. Le droit **Dossiers étudiants** seul ne suffit pas. Le [raccordement Back](https://github.com/SabSab93/epolia-back/blob/main/CATALOG_SUGGESTIONS.md) nécessite une activation distincte en DEV, après validation. La PROD reste indisponible pour ces échanges.

- Pour approuver, attendre la présence au catalogue d’une prestation de même nom dans le bon domaine. Actualiser le catalogue et vérifier l’entrée. La gestion directe du catalogue reste à venir.
- Pour refuser, indiquer uniquement le motif destiné à l’étudiant. Vérifier la file **E-mails en attente** avant toute reprise après une interruption. Une relance conserve le motif et la décision. Une acceptation par le fournisseur ne garantit pas la réception en boîte.
- Le test à deux serveurs ci-dessous crée deux propositions fictives, contrôle les habilitations, l’approbation, le refus et la reprise avec envoi désactivé. Il vérifie la file après redémarrage du Back.

## Premier accès et récupération

Sur une base de test isolée, `node src/provision.ts bootstrap` depuis `server/` crée le premier compte complet si la base est vide. Après vérification d’identité, `recover` remplace le mot de passe et le facteur, conserve les droits et invalide les sessions. Réserver ces commandes au responsable du provisionnement avec la connexion de migration et la clé de chiffrement correspondante.

Fournir en privé sur l’entrée standard un JSON avec `email`, `password`, `secret` (nouveau secret TOTP de 20 octets en base32) et `code` (six chiffres sur 30 secondes). Ne saisir aucun secret dans les arguments ou les journaux.

## Tester les deux serveurs sur des données fictives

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

Le test doit afficher `pass 1`, `fail 0` puis `server stopped`. Les refus 401 et 403 font partie du test. En cas d’échec, arrêter la préparation, vérifier la première assertion en erreur et les versions des deux dépôts, corriger puis reprendre depuis le début. GitHub Actions contrôle l’inventaire et les tests propres à l’Admin. Le scénario complet avec les deux serveurs se lance ici.

## Avant de fermer l’ancien accès

1. **Recenser.** Dans un support privé, relever les identifiants des comptes publics portant le rôle `ADMIN`, leur état et les identifiants autorisés par `STUDENT_VERIFICATION_REVIEWER_IDS`. Relever séparément les comptes actifs et les habilitations dans **Accès de l’équipe → Membres et droits**. Ne copier aucun mot de passe, facteur de connexion, jeton ou lien d’invitation.
2. **Décider avec l’équipe.** Pour chaque identifiant public, faire confirmer l’identité de la personne, son identifiant interne ou la mention « aucun successeur », les droits approuvés et la personne qui valide. Un compte suspendu ou un accès retiré reste écarté. Bloquer la bascule si une ligne manque, si un identifiant est ambigu ou si les droits diffèrent. Aucune correspondance par e-mail.
3. **Vérifier les connexions.** Un responsable doit réussir une nouvelle connexion interne avec son mot de passe et son code à six chiffres, puis ouvrir **Accès de l’équipe**. Garder cet accès complet. Pour un nouvel agent, utiliser [l’invitation interne](#inviter-une-personne-en-dev) et choisir ses droits explicitement. Dans deux sessions distinctes, vérifier que l’étudiant et l’agent de même adresse restent connectés et ne peuvent pas échanger leurs identifiants de connexion.
4. **Comparer les décisions.** La répétition garde l’ancien Back disponible localement et démarre une deuxième instance pour le nouvel accès. Une décision historique conserve son auteur public dans `reviewed_by_user_id`. Sur un autre dossier, l’auteur interne figure dans `student_record_actions.actor_id`, avec le numéro de requête. Le champ public reste vide. Si un contrôle échoue, ne pas basculer.
5. **Après accord uniquement**, suivre la [procédure du Back](https://github.com/SabSab93/epolia-back/blob/main/STUDENT_VERIFICATION_DEPLOYMENT.md#avant-toute-bascule-dev) pour la sauvegarde, la migration préparée et les clés. Vider la liste historique avant d’activer l’accès signé. Contrôler que l’ancienne session publique et une nouvelle connexion ne peuvent plus traiter de justificatif. L’étudiant doit toujours pouvoir consulter son statut.

## Si le traitement tombe en panne

1. **Suspendre les décisions.** En cas de réponse interrompue, relire le dossier avant tout nouvel envoi. Après accord pour l’environnement concerné, retirer `ADMIN_RECORDS_PRIVATE_KEY` du serveur Admin puis `ADMIN_RECORDS_PUBLIC_KEY` du Back. Garder `STUDENT_VERIFICATION_REVIEWER_IDS` vide, y compris si une ancienne version de l’application est redéployée.
2. **Vérifier l’état sûr.** Le responsable peut gérer l’équipe. Les dossiers sont indisponibles pour lui (503). L’agent révoqué et l’ancien accès public restent bloqués. Conserver les décisions et leurs traces. Ne restaurer ni une ancienne liste d’habilitations ni une sauvegarde par-dessus les données. Ne jamais annuler une migration Prisma.
3. **Reprendre après correction et validation.** Vérifier les versions compatibles et les droits actuels, rétablir l’accès signé côté Back puis Admin et refaire les contrôles avec un dossier fictif. Vérifier que seules les personnes encore habilitées peuvent décider et que les auteurs historiques sont inchangés.

Les clés sont communes aux deux échanges signés. Les retirer suspend également la modération des prestations. Pour suspendre uniquement les prestations, désactiver leur indicateur sur le Back après accord. Conserver les traces et vérifier que les comptes publics ne retrouvent aucun accès.

# Epolia Admin

- Garder le métier dans `src/domains/<domaine>/`. Placer la logique réactive de parcours dans `composables/use<NomDuComposant>.ts` et exporter la fonction du même nom.
- Réserver `src/shared/components/` aux composants partagés, `stories/` à leurs exemples et `src/tests/` aux suites de tests. Routes dans `src/router/`, thème dans `src/assets/`.
- Importer les fichiers internes par `@/`. Dans les composants Vue, utiliser l’ordre template, script, puis style si nécessaire.
- Préfixer les interfaces par `I`. Suffixer les contrats API par `Dto`, les alias de type par `Types` et les enums par `Enum`. Conserver les noms exigés par les bibliothèques.
- Réutiliser les primitives, Tailwind et les tokens `epolia-*`. Employer un vrai lien pour changer de rubrique. Vérifier clavier, focus, cibles tactiles et retour à la ligne.
- Conserver le sprint d’engagement des exemples et afficher « Indisponible » pour une information absente. Les données de ce lot sont locales et fictives.
- Laisser les changements non commités pour Sabrina, qui crée les commits et pousse les branches. Utiliser les préfixes Git du projet.

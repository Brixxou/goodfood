// PreCompact : cette sortie sert de consigne au résumé de compaction.
process.stdout.write(`Garde dans le résumé :
- le chantier en cours (chemin du fichier) et les critères « Fini quand » encore ouverts ;
- les décisions prises dans la conversation et pas encore écrites dans contexte/, avec leur raison ;
- les commandes de vérification lancées et leur résultat exact ;
- les pistes essayées puis abandonnées, avec la cause ;
- les demandes et corrections de l'utilisateur, mot pour mot.
L'état des branches et des autres chantiers sera réinjecté au redémarrage, inutile de le recopier.
`);

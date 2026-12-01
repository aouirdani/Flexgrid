# Protocole de benchmark — proposition, aucune expérience exécutée

## Réseaux de référence

**CIGRE LV.** Utiliser comme candidat le constructeur
`pandapower.networks.create_cigre_network_lv()`. Consigner la version verrouillée,
les paramètres, phases/équilibrage, sous-réseaux utilisés, bases nominales,
transformateurs, charges et types de production. Vérifier la connexion de tous
les nœuds retenus au slack et documenter toute simplification. Une version
équilibrée ne constitue pas un benchmark triphasé déséquilibré.

**IEEE 33-bus.** Utiliser comme candidat `pandapower.networks.case33bw()`, souvent
désigné « IEEE 33-bus ». Documenter précisément cette variante et sa provenance
Baran-Wu plutôt que supposer une correspondance universelle au seul nom.
Consigner état des interrupteurs, radialité, puissances, tensions et impédances.
Si les limites thermiques ne sont pas renseignées de façon exploitable, les
définir comme hypothèses de scénario explicites et analyser leur sensibilité.
Ne pas présenter une limite synthétique comme une donnée historique du réseau.

Sources techniques des constructeurs à vérifier au sprint réseau :
[réseaux CIGRE de pandapower](https://pandapower.readthedocs.io/en/latest/networks/cigre.html)
et [cas de référence pandapower](https://pandapower.readthedocs.io/en/latest/networks/power_system_test_cases.html).
Ces liens désignent de la documentation logicielle, pas une revue bibliographique.
Aucun réseau ni jeu de données n'est importé ou redistribué au Sprint 0.

## Scénarios expérimentaux

Fixer les paramètres avant exécution : horizon d'activation, fenêtre de récupération,
pas de 15 minutes, implantation et taille des actifs, état initial, profil de
référence, disponibilité, météo et limites électriques.

1. Cas déterministe nominal, batteries seules, pour vérifier les bilans.
2. Forte demande et actifs en bout de départ, avec risque de sous-tension/surcharge.
3. Production distribuée élevée, avec possibilité de surtension/inversion de flux.
4. Faible énergie disponible, activation prolongée et récupération contrainte.
5. Disponibilités corrélées et erreurs de prévision hors échantillon.
6. Après implémentation : EV avec départs et besoins d'énergie, PAC avec confort.

Croiser niveau de pénétration, emplacement, sévérité et durée des sollicitations.
Ne pas mélanger effets de taille d'actifs et effets d'algorithme. Les plages
numériques, graines, nombre de répétitions et critères d'arrêt seront enregistrés
dans les configurations avant de lancer les benchmarks.

## Baselines B0 à B4

Ces étiquettes sont des comparateurs internes proposés, pas des méthodes publiées
attribuées à des auteurs. Elles ne sont pas encore implémentées.

| Baseline | Construction | Limites à mesurer |
| --- | --- | --- |
| B0 | Somme des puissances nominales disponibles, sans couplage énergétique ou réseau | Surestimation potentielle, trajectoires irréalisables |
| B1 | Modèles physiques des actifs et couplage temporel, sans contraintes réseau | Violations électriques possibles |
| B2 | B1 avec réseau déterministe, disponibilité supposée connue et récupération | Sensibilité à l'erreur de disponibilité et au modèle électrique |
| B3 | B2 avec traitement explicite de l'incertitude à risque fixé, dispatch figé | Calibration du risque et erreur de livraison |
| B4 | B3 avec observation et recalcul à chaque pas, mêmes modèles et informations exogènes | Gain éventuel et coût du recalcul |

Pour H2, ajouter une ablation sans récupération à B2. Pour H5, garder les autres
contraintes identiques et comparer approximation électrique et référence AC.
Déclarer les informations observables à chaque instant ; B4 n'a pas accès au futur.
Les comparaisons utilisent les mêmes scénarios, demandes et budgets de calcul.

## Indicateurs

- Enveloppe : bornes kW au raccordement, durée admissible et énergie kWh sur
  trajectoires réalisables. Ne pas additionner des maxima par pas incompatibles.
- Livraison : `F_delivered = P_baseline - P_measured`, puis erreur
  `e = F_delivered - F_requested`, MAE en kW, maximum absolu et énergie non
  livrée `sum(max(F_requested - F_delivered, 0) * dt)` pour une demande montante.
  Pour une activation descendante, définir la métrique avec le signe approprié.
- Suivi signé : `sum(e * dt)` en kWh, à distinguer de l'erreur absolue cumulée
  `sum(abs(e) * dt)` pour éviter les compensations trompeuses.
- Faisabilité : fréquence et amplitude des violations d'énergie, puissance,
  confort, tensions et charges thermiques ; distinguer violations et
  non-convergences AC. Rapporter aussi les cas déclarés infaisables par le solveur.
- Récupération : énergie déplacée, maximum de rebond en kW, durée, écart d'état
  terminal et violations réseau pendant la fenêtre complète de récupération.
- Incertitude : succès empirique par trajectoire et par pas, intervalle de
  confiance et niveau de risque visé ; couverture conditionnelle si pertinente.
- Calcul : temps mural, mémoire, statut solveur, tolérances, gap et délai dépassé.
  Pour un volume d'enveloppe estimé, publier méthode, normalisation et dimensions.

Une mesure simulée n'est pas une mesure de terrain. Le baseline est une trajectoire
contrefactuelle déclarée ; tester sa sensibilité, ses erreurs et ses biais.

## Reproductibilité

1. Publier commit du code, empreinte de `uv.lock`, Python, OS/architecture, CPU,
   versions du solveur, paramètres et tolérances, et nombre de threads.
2. Identifier chaque scénario avec configuration, graine et empreinte des données.
   Vérifier licences et provenance ; publier seulement des données autorisées.
3. Séparer entraînement/calibration/test par trajectoires, sans fuite temporelle.
4. Versionner le protocole et fixer critères d'acceptation, répétitions et
   analyses avant observation des résultats. Déclarer les déviations ultérieures.
5. Préserver les sorties brutes : états, consignes, mesures simulées, statuts,
   erreurs, temps et non-convergences. Ne pas sélectionner seulement les succès.
6. Comparer des essais appariés avec mêmes perturbations. Rapporter effectifs,
   distributions, dispersion et intervalles, sans déduire une garantie réelle.

## Validation AC

Après dispatch, rejouer chaque pas et la récupération dans un calcul AC avec les
puissances actives/réactives du scénario, puis contrôler convergence, tensions
et taux de charge. La validation doit utiliser un calcul distinct de
l'approximation d'optimisation. Un pas non convergent est rapporté comme échec
de validation, pas comme preuve d'une solution acceptable ni d'impossibilité physique.

Déclarer les seuils de tension et de charge, les tolérances numériques, le modèle
de phase, le slack, le contrôle des prises et les hypothèses de réactif.
Comparer écarts de tension et pertes à la référence AC et publier les échecs.
Un ajustement de consigne après échec doit être tracé comme une nouvelle solution.
Cette validation statique ne certifie pas stabilité dynamique ou sûreté réelle.

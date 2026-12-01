# Spécification scientifique — Sprint 0

## Problématique

L'addition des puissances nominales des ressources distribuées ne suffit pas à
décrire leur flexibilité activable. État énergétique, disponibilité, durée,
topologie, tension, limites thermiques et récupération après activation peuvent
réduire ou déplacer la réponse. Une enveloppe calculée et une réponse mesurée
sont des objets distincts ; leur écart dépend notamment du modèle et du baseline.

## Question de recherche

Comment construire une enveloppe temporelle de flexibilité sous contraintes
physiques et réseau, puis quantifier, en simulation d'abord, l'écart entre
activation demandée et puissance livrée, y compris pendant la récupération ?

## Objectifs

1. Construire des modèles d'actifs explicites et vérifiables par bilan d'énergie.
2. Formaliser les trajectoires admissibles, puis les contraintes électriques.
3. Étudier l'incertitude d'état, de disponibilité, de charge et de production.
4. Mesurer les écarts de livraison avec baseline, métrologie et temporalité définis.
5. Comparer les variantes selon un protocole reproductible et une validation AC.

## Contributions envisagées

Le **Flexibility Envelope Engine** doit représenter des ensembles de trajectoires
de puissance admissibles à un point de raccordement et sur un horizon donné.
Des intervalles indépendants par pas ne représentent pas les couplages d'énergie.
Le mécanisme de **Closed-Loop Flexibility Delivery Assurance** vise à associer
prévision, dispatch, observation de la réponse, quantification de l'écart et
recalcul de l'enveloppe. Le terme « assurance » est un nom de mécanisme envisagé,
pas une certification ni une garantie de livraison réelle.

Ces contributions sont des pistes à confronter à la littérature. Aucune
nouveauté scientifique n'est affirmée. Une revue bibliographique vérifiée devra
précéder les revendications et les choix définitifs de comparaison.

## Hypothèses testables

| Hypothèse | Énoncé à tester | Comparaison envisagée |
| --- | --- | --- |
| H1 | Les contraintes réseau changent la flexibilité admissible et réduisent les violations AC par rapport à une agrégation sans réseau. | B1 contre B2, mêmes ressources et demandes |
| H2 | Les contraintes temporelles et la récupération évitent des trajectoires énergétiques irréalisables malgré une admissibilité instantanée. | B0/B1 et ablation de B2 sans récupération |
| H3 | Une prise en compte calibrée de la disponibilité améliore le respect du niveau de risque fixé, au prix éventuel d'une capacité offerte moindre. | B2 contre B3 sur scénarios hors échantillon |
| H4 | Le recalcul en boucle fermée réduit l'erreur de suivi cumulée sous perturbations par rapport à un dispatch figé. | B3 contre B4, mêmes perturbations |
| H5 | Une approximation électrique sélectionnée peut réduire le temps de calcul tout en respectant des seuils d'écart AC prédéfinis. | Approximation de B2/B3 contre référence AC, budget identique |

Ces hypothèses peuvent être rejetées. Les seuils, budgets et tests statistiques
seront fixés avant les expériences ; aucun gain n'est présupposé.

## Périmètre du MVP et du Sprint 0

Le MVP visé comporte un réseau radial de référence, un horizon à pas de 15 minutes,
des batteries puis EV et pompes à chaleur, une première enveloppe déterministe,
une activation simulée et une validation AC a posteriori.

Le Sprint 0 implémente seulement le bilan batterie, ses validations physiques,
les tests unitaires, l'organisation du dépôt et l'infrastructure déclarative.
Les modèles EV/PAC décrits restent des contrats de travail. Réseaux, enveloppes,
optimisation, prévisions, probabilités, livraison et vérification AC ne sont pas
encore implémentés. Aucun GNN, modèle LLM, dashboard ou agent n'est développé.

## Limites scientifiques

Le modèle batterie est déterministe, agrégé et à rendement constant. Il ignore
vieillissement, température, autodécharge, rampes, latences et convertisseur
réactif. La mesure parfaite des états n'est qu'une hypothèse de simulation.
Le baseline contrefactuel n'est pas directement observable lors d'une activation.
La représentativité des réseaux tests ne vaut pas validation sur réseau réel.
Une fréquence empirique de succès n'établit pas de garantie individuelle.

Une validation AC statique ne prouve ni stabilité dynamique, ni qualité de
l'énergie, ni sûreté en régime perturbé. Les conclusions resteront conditionnées
aux modèles, scénarios, horizons, critères et incertitudes publiés. Aucune
référence bibliographique ni aucun résultat expérimental n'est ajouté au Sprint 0.

# Hypothèses de modélisation

## Conventions, unités et temps

- Puissance active consommée positive au point de raccordement ; injection négative.
- Batterie : `P_net = P_charge - P_discharge`, avec les deux composantes non négatives.
- Flexibilité montante du point de vue du réseau : réduction de consommation,
  `F_up = P_baseline - P_activated`, positive pour un soulagement de la demande.
  La flexibilité descendante correspond à une augmentation de consommation.
- Puissances en kW, énergies en kWh, temps en heures, rendements sans unité.
  Tension en p.u. sur une base nominale documentée, courant en A et réactif en kvar.
- Les adaptateurs pandapower convertiront explicitement kW/kvar vers MW/Mvar,
  et A vers kA. Les bases ligne-ligne ou phase-neutre seront précisées par réseau.
- Pas de référence : 15 minutes, soit `dt_hours = 0.25`. Puissances constantes
  et mesures moyennes sur `[t, t + dt)`, état énergétique aux frontières.
  Horodatages futurs en UTC ; changements d'heure traités à l'affichage.

Le modèle batterie accepte tout pas strictement positif et fini pour les tests
et simulations. Il ne convertit pas implicitement des minutes en heures.

## Batterie — implémenté

La capacité nominale `C > 0` est distincte de la plage de fonctionnement :
`0 <= E_min < E_max <= C`, avec `E_min <= E_initial <= E_max`.
Les puissances maximales sont finies et non négatives (zéro désactive une direction).
Les rendements sont finis et dans `(0, 1]`.

```text
E_next = E_current + eta_charge * P_charge * dt
                   - P_discharge * dt / eta_discharge
0 <= P_charge <= P_charge_max
0 <= P_discharge <= P_discharge_max
P_charge * P_discharge = 0
E_min <= E_current, E_next <= E_max
```

Les puissances sont mesurées côté réseau AC et l'énergie est celle stockée.
Avec puissance constante et une seule direction active, l'énergie varie de façon
monotone ; vérifier les deux extrémités suffit pour ce modèle sur un intervalle.

```text
E_grid = (P_charge - P_discharge) * dt
Delta_E = eta_charge * P_charge * dt - P_discharge * dt / eta_discharge
Loss = (1 - eta_charge) * P_charge * dt
     + (1 / eta_discharge - 1) * P_discharge * dt
E_grid = Delta_E + Loss
SOC = E_next / C
```

Les bornes sont vérifiées strictement, sans saturation ni tolérance implicite.
Les nombres non finis, booléens et chaînes sont refusés. Les dépassements
arithmétiques sont refusés. Les calculs utilisent des flottants : les tests de
bilan emploient des comparaisons approchées, jamais une correction du dispatch.
Le résultat expose état avant/après, puissances, durée, énergie réseau, variation
stockée, pertes et SOC. L'appelant transmet explicitement l'état au pas suivant.
Ni rendement dépendant du point de fonctionnement, ni autodécharge, vieillissement,
consommation auxiliaire, rampe ou fourniture de réactif ne sont modélisés.

## Véhicules électriques — recharge unidirectionnelle implémentée

`ElectricVehicle` représente un véhicule et une seule fenêtre de connexion connue.
Ses paramètres sont immuables. La capacité nominale et les bornes énergétiques
suivent les conventions batterie : `0 <= E_min < E_max <= capacity_kwh`, avec
`E_min <= E_initial <= E_max`. La puissance maximale est strictement positive,
et `0 < eta_charge <= 1`. Le besoin au départ est un seuil minimal dans
`[0, E_max]` ; un seuil inférieur à `E_min` est autorisé et déjà satisfait par
tout état admissible. Une exigence supérieure à `E_max` est refusée, même si
elle reste inférieure à la capacité nominale.

```text
E[t+1] = E[t] + eta_charge * P_charge[t] * dt
SOC[t] = E[t] / capacity_kwh
0 <= P_charge[t] <= P_charge_max
E_min <= E[t], E[t+1] <= E_max
P_charge[t] = 0 si le véhicule est déconnecté
E[departure_step] >= required_departure_energy_kwh
```

Les puissances sont mesurées côté réseau AC en kW, les énergies en kWh et `dt`
en heures. Le pas est commun à toute une simulation, configurable, strictement
positif et fini ; la référence reste 0.25 h. Les rendements sont constants et
la puissance reste constante sur chaque intervalle.

Les indices sont des entiers non négatifs, hors booléens. `E[t]` est l'état à
la frontière `t * dt`, et `P_charge[t]` s'applique sur `[t * dt, (t+1) * dt)`.
La connexion satisfait `arrival_step <= t < departure_step`, avec arrivée
strictement antérieure au départ. La recharge est donc autorisée à l'arrivée,
et interdite sur l'intervalle qui commence au départ. Le dernier intervalle
autorisé est `departure_step - 1` : son résultat est l'état contrôlé au départ.

`simulate` attend un planning commençant à 0, de longueur `N >= departure_step`.
Les états retournés contiennent `N+1` valeurs, dont `E[0] = initial_energy_kwh`,
et les résultats par intervalle contiennent `N` valeurs. Un planning plus court
est refusé, même si le besoin énergétique est déjà satisfait. Des intervalles
après le départ sont autorisés uniquement à puissance nulle. Le résultat expose
les trajectoires immuables d'énergie et de SOC, les bilans par pas et l'énergie
au départ. Le modèle ne crée ni ne complète automatiquement un planning.

```text
E_grid[t] = P_charge[t] * dt
Delta_E[t] = eta_charge * E_grid[t]
Loss[t] = E_grid[t] - Delta_E[t]
E_grid[t] = Delta_E[t] + Loss[t]
remaining_required_energy_kwh(E) = max(E_required - E, 0)
minimum_grid_charge_energy_kwh(E) = max(E_required - E, 0) / eta_charge
```

Le déficit stocké et l'énergie minimale à prélever au réseau sont distincts.
Ils ne prouvent pas que la puissance et le temps de connexion restants suffisent
à atteindre le besoin. Un état initial dans les bornes reste accepté même si
une durée de connexion donnée ne permet pas de satisfaire le départ : le planning
sera alors refusé lors du contrôle de l'état terminal.

`step` vérifie les bornes, la disponibilité et le besoin en atteignant le départ ;
il vérifie également ce besoin pour un état fourni au départ ou après celui-ci.
`validate_departure_energy` permet un contrôle explicite du seuil. Une action
irréalisable ou un besoin non satisfait lève `InfeasibleEVAction`, sous-classe
de `ValueError`. Les nombres non finis, durées invalides et indices invalides
sont refusés. Aucun clipping, tolérance cachée ou arrondi intermédiaire n'est
appliqué ; les dépassements arithmétiques sont également refusés.

Le modèle est déterministe et strictement unidirectionnel : puissance négative
et V2G sont exclus. Sans consommation de traction ni pertes à l'arrêt, l'énergie
reste constante hors connexion ; `E_initial` représente aussi l'énergie à
l'arrivée. L'énergie au départ est mesurée avant tout trajet, sans retrait
automatique d'énergie de mobilité. Plusieurs séjours, trajets, disponibilité
incertaine, rampes, vieillissement, température, régulation réseau et optimisation
du planning ne sont pas modélisés. Les états calculés sont simulés et ne
constituent pas une garantie de livraison réelle.

## Pompes à chaleur — prévu, non implémenté

Premier candidat : modèle thermique RC agrégé, température intérieure comme état,
puissance électrique bornée, COP déclaré et température extérieure exogène.
Pour un modèle de chauffage à une zone, avec `R` en K/kW thermique et `C_th`
en kWh/K :

```text
C_th * dT_in/dt = (T_out - T_in) / R + COP * P_electric + Q_internal
T_min(t) <= T_in(t) <= T_max(t)
```

La discrétisation devra être validée par rapport à la constante de temps ; un pas
de 15 minutes n'est pas automatiquement assez fin. Ni eau chaude sanitaire,
cyclage, dégivrage ni confort multi-zone ne sont inclus sans modèle explicite.

## Contraintes électriques — prévues, non implémentées

Topologie et affectation des actifs aux nœuds sont explicites. Une première
approximation radiale pourra être utilisée pour optimiser, mais une vérification
AC contrôlera tensions, courants de ligne et charges des transformateurs.
Les seuils seront des paramètres du scénario, pas des limites réglementaires
universelles. Le bus de référence, les prises, limites de réactif, bases, phases
et conventions de pertes doivent être consignés. Une non-convergence AC est un
échec de validation à rapporter ; elle ne permet aucune conclusion de faisabilité.
L'analyse équilibrée ne justifie pas une conclusion sur les déséquilibres LV.

## Hypothèses probabilistes — prévues, non implémentées

Séparer incertitudes de disponibilité, d'état, de météo, de demande et de mesure.
L'indépendance entre ressources n'est pas supposée par défaut : des facteurs
communs doivent être représentés ou faire l'objet d'analyses de sensibilité.
Séparer apprentissage, calibration et test par trajectoires et périodes ; ne pas
réutiliser les scénarios d'optimisation comme preuve de couverture.

Un futur niveau de risque `alpha` concernera un événement clairement défini
(ponctuel ou simultané sur l'horizon). Une couverture empirique sera accompagnée
du nombre de trajectoires, d'un intervalle d'incertitude et des violations hors
échantillon. Aucune distribution ou probabilité calibrée n'est fournie ici.

## Récupération énergétique — prévue, non implémentée

Une activation de batterie peut déplacer l'énergie requise plus tard ; pour une
PAC, une baisse thermique peut entraîner un rebond de consommation. Le signe,
la fenêtre, l'énergie de récupération et le pic doivent être suivis par rapport
à une même trajectoire de référence. Les pertes empêchent d'assimiler énergie
effacée et énergie récupérée.

Fixer avant l'expérience une condition terminale (état identique au baseline ou
écart borné déclaré), un délai de récupération et des limites réseau pendant
cette récupération. Un horizon trop court peut masquer le rebond. Le modèle
batterie seul n'impose ni état terminal ni stratégie de récupération ; ces
contraintes appartiendront à la simulation et à l'optimisation.

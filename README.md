# FlexiGrid-FR

Plateforme open source de recherche et d'ingénierie pour étudier la flexibilité
énergétique des ressources distribuées, destinée aux gestionnaires de réseau
(DSO) et aux agrégateurs (FSP). Licence Apache 2.0.

Le **Flexibility Envelope Engine** et le mécanisme de **Closed-Loop Flexibility
Delivery Assurance** constituent les axes de développement envisagés. Le Sprint 0
fournit uniquement un modèle batterie déterministe testé, indépendant du solveur.
Il ne calcule pas encore d'enveloppe réseau. Les capacités des premières versions
seront **simulées** : aucune garantie de livraison réelle ni originalité
scientifique n'est revendiquée.

## Démarrage

Prérequis : Python 3.12, uv >= 0.10.4 et Git. Docker Compose est optionnel pour
préparer l'infrastructure ; aucun service n'est nécessaire aux tests batterie.
Le Python système peut être différent : `.python-version` sélectionne 3.12.

**État de cette initialisation :** les tests, Ruff et le build du noyau passent.
`uv.lock` reste à générer : le terminal de cette session ne peut pas accéder à
PyPI. Mypy et la résolution conjointe des groupes n'ont donc pas été validés.
Voir [le rapport d'environnement](docs/environment.md) pour terminer cette étape.

```bash
# Depuis la racine ; après génération du lockfile (voir docs/environment.md).
uv sync --locked --python 3.12 --group dev
uv run --locked pytest
uv run --locked ruff check .
uv run --locked ruff format --check .
uv run --locked mypy
```

Le groupe `dev` est le seul activé par défaut. Le paquet est installé en mode
éditable depuis `packages/energy_engine/src` ; aucun `PYTHONPATH` à modifier.

```python
from flexigrid.assets import Battery

battery = Battery(
    capacity_kwh=10,
    max_charge_power_kw=4,
    max_discharge_power_kw=3,
    charge_efficiency=0.9,
    discharge_efficiency=0.8,
    initial_energy_kwh=5,
    min_energy_kwh=1,
    max_energy_kwh=9,
)
step = battery.step(
    current_energy_kwh=battery.initial_energy_kwh,
    charge_power_kw=4,
    dt_hours=0.25,
)
print(step.next_energy_kwh)  # 5.9 kWh (exemple arithmétique, pas résultat de benchmark)
# Au pas suivant, passer explicitement step.next_energy_kwh.
```

Les paramètres et résultats sont immuables. Toute valeur non finie, durée non
positive ou action irréalisable lève `ValueError` (ou sa sous-classe
`InfeasibleBatteryAction` pour les contraintes physiques). Les bornes sont
inclusives et strictes, sans clipping ni tolérance cachée. La puissance consommée
au raccordement est `P_charge - P_discharge`. Le bilan inclut les pertes de
conversion ; voir [les hypothèses](docs/model_assumptions.md).

## Dépendances à la demande

| Groupe | Usage prévu |
| --- | --- |
| `dev` | Pytest, couverture, Ruff, Mypy |
| `api` | FastAPI, Pydantic, Uvicorn |
| `energy` | pandapower, Pyomo, HiGHS, NetworkX |
| `data` | NumPy, SciPy, Polars, DuckDB, PyArrow |
| `ml` | Scikit-learn, LightGBM, XGBoost, PyTorch |
| `gnn` | PyTorch, PyTorch Geometric, sans extensions natives additionnelles |
| `copilot` | LangGraph, Qdrant client, Sentence Transformers, client OpenAI compatible |
| `mlops` | Réservé, vide ; MLflow sera ajouté ultérieurement |

Exemple pour un futur travail énergie :

```bash
uv sync --locked --no-default-groups --group energy
# Pour conserver aussi les outils de développement :
uv sync --locked --group energy
```

Les groupes sont résolus ensemble par uv, mais installés uniquement à la demande.
Éviter `--all-groups`. Les groupes sont des dépendances de développement du dépôt,
pas des extras publiés. Aucun modèle BGE-M3/LLM n'est téléchargé ; aucune
compilation de llama.cpp n'est configurée. L'API, le dashboard, le GNN, le copilot
et le moteur d'optimisation restent à implémenter.

## Infrastructure locale

`docker-compose.yml` prépare PostgreSQL 17, Redis 7 et Qdrant avec versions
explicites, volumes persistants, contrôles de santé et réseau interne. Les ports
publiés sont liés à `127.0.0.1`. Aucun conteneur n'a été lancé par le Sprint 0.

```bash
cp .env.example .env
# Remplir POSTGRES_PASSWORD, REDIS_PASSWORD et QDRANT_API_KEY localement.
docker compose --env-file .env config --quiet
# Démarrage éventuel à l'initiative de l'utilisateur : docker compose up -d
```

Les mots de passe vides sont refusés. Ne pas versionner `.env` ; la sortie complète
de `docker compose config` peut contenir des secrets, préférer `--quiet`.
Les volumes survivent à `docker compose down` ; l'option `-v` les détruit.
Les healthchecks et images ne sont pas validés en exécution sans démarrer les
services. Ce fichier vise le développement local, pas un déploiement de production.

## Organisation et documentation

- `packages/energy_engine/src/flexigrid/` : domaine scientifique et futurs modules.
- `services/api/`, `apps/dashboard/` : emplacements réservés.
- `tests/assets/` : validation du modèle batterie.
- `benchmarks/cigre_lv/`, `benchmarks/ieee_33/` : protocoles futurs, sans données.
- `experiments/`, `datasets/`, `configs/`, `infra/` : conventions de travail.
- [Spécification scientifique](docs/scientific_spec.md),
  [hypothèses de modélisation](docs/model_assumptions.md),
  [protocole de benchmark](docs/benchmark_protocol.md).
- [Environnement, compatibilité et état des vérifications](docs/environment.md).
- [Contribuer](CONTRIBUTING.md), [sécurité](SECURITY.md),
  [code de conduite](CODE_OF_CONDUCT.md), [citation](CITATION.cff).

La licence du code n'accorde aucun droit sur des données tierces. Aucune donnée
de réseau protégée, mesure personnelle ou clé privée ne doit être publiée.

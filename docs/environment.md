# Environnement et validation — Sprints 0 et 0.1

## Inspection préalable

Le dossier initial était vide, sans code, sans configuration et sans dépôt Git.
Aucun fichier préexistant n'a été remplacé. Aucun dépôt distant, push ou conteneur
n'a été créé. Les modules futurs sont seulement des emplacements documentés.

| Élément | Observation locale |
| --- | --- |
| Architecture | `arm64`, Apple Silicon |
| macOS | 27.2.1, selon `sw_vers` |
| Python par défaut | 3.15.2, non utilisé pour ce projet |
| Python sélectionné | CPython 3.12.12, natif ARM64 |
| uv | 0.10.4 |
| Git | 2.54.0 (Apple Git-157) |
| Docker CLI | 29.8.2 |
| Docker Compose | v5.5.0 |
| OpenMP | `/opt/homebrew/opt/libomp/lib/libomp.dylib` présent |

**Versions de référence : CPython 3.12.12 natif ARM64 et uv 0.10.4.**
`.python-version` sélectionne 3.12, et `requires-python` refuse les autres
versions mineures ; le choix de 3.12.12 doit être explicite pour reproduire
la version de référence. Le backend PEP 517 est `setuptools.build_meta`, fixé à
84.2.1 pour rendre sa version de build explicite. Le paquet source est découvert
dans `packages/energy_engine/src`. L'installation éditable et le build sdist puis
wheel ont été exécutés avec ce backend. Le marqueur `py.typed` est inclus.

## Historique réseau et état actuel du lockfile

Lors du Sprint 0, `uv lock --python 3.12` a échoué après trois tentatives de connexion à PyPI :
le terminal n'a pas pu résoudre le nom du registre. Une lecture HTTPS par curl
a échoué de la même façon. La demande d'exécution réseau hors sandbox a été
rejetée automatiquement par la politique de permissions de cette session.
La lecture web de documentation éditeur était disponible séparément ; elle
n'accorde pas l'accès réseau au processus uv.

Le cache initial était également insuffisant pour une résolution hors ligne.
Ces échecs décrivent l'état du Sprint 0, pas celui constaté lors de l'audit suivant.

**Au Sprint 0.1, `uv.lock` est présent et cohérent avec `pyproject.toml`.**
Il contient **145 paquets, dont le projet local**. Les contrôles
`uv lock --offline --verbose --dry-run` et `uv lock --offline --verbose --check`
réussissent. Ils réutilisent le lockfile existant ; ils ne constituent pas une
nouvelle résolution depuis zéro. Aucun lockfile n'a été fabriqué ou modifié
pendant l'audit, et aucun téléchargement n'a été lancé.

La compatibilité des versions verrouillées est validée au niveau des contraintes.
L'installation effective de tous les groupes et leur fonctionnement ne sont pas
encore vérifiés. Le workflow CI conserve le contrôle `uv lock --check`.

Pour poursuivre les validations locales, seuls les outils de test et de lint
déjà présents dans le cache uv ont été réutilisés. Des wheels temporaires ont
été reconstituées à partir de leurs distributions déjà extraites, sans modification
du code des outils, dans `/private/tmp/flexigrid-cached-wheels`. Leur installation
et le build utilisent un cache temporaire distinct ; aucun cache global n'est
modifié. Ce mode de secours ne remplace pas l'installation depuis le lockfile actuel.

Outils effectivement installés dans `.venv` : Pytest 9.2.0, pytest-cov 7.1.0,
Ruff 0.17.6 et leurs dépendances de test. Le backend setuptools 84.2.1 a été
utilisé dans un environnement de build isolé. Le noyau FlexiGrid-FR n'a aucune
dépendance d'exécution. Mypy n'avait pas pu être installé au Sprint 0.
Il est déclaré et verrouillé en version 1.20.2, mais sa distribution
manque toujours dans les caches inspectés et son exécution reste à confirmer
après installation. Aucun groupe optionnel n'a été installé pendant l'audit.

## Vérification de compatibilité : portée et limites

Les quatre niveaux de validation suivants doivent être distingués :

| Niveau | État après l'audit du Sprint 0.1 |
| --- | --- |
| Validation des métadonnées | Les métadonnées des 144 dépendances externes ont été lues dans le cache. Elles acceptent Python 3.12 ; les 217 exigences transitives actives sur macOS ARM64 sont satisfaites. Aucun conflit de versions identifié, pour chaque groupe et leur combinaison. |
| Disponibilité des distributions | Les 125 dépendances applicables au Mac M1 ont chacune une wheel compatible ARM64 ou universelle référencée dans le lockfile. L'inventaire des caches globaux et temporaires trouve 88 distributions correspondantes disponibles et 37 manquantes. Une référence de wheel ne signifie pas que son contenu est en cache. |
| Installation réelle | Le noyau, son installation éditable, son build et les outils de test/lint du Sprint 0 ont été vérifiés. L'installation de l'environnement verrouillé complet et de tous les groupes reste à effectuer. |
| Validation fonctionnelle | Les 134 tests batterie ont réussi avec une couverture à 100 %, et Ruff est conforme dans l'environnement initial. Les imports et calculs des groupes optionnels ne sont pas validés. Mypy reste à exécuter après installation. |

L'environnement initial utilise coverage 7.17.5, contre 7.18.0 dans le lockfile.
Les tests doivent donc être relancés après synchronisation avant d'attribuer leurs
résultats à l'environnement verrouillé exact. Une métadonnée en cache ne remplace
ni une distribution installable hors ligne, ni un test fonctionnel.

| Groupe | Contrôle disponible / vérification encore nécessaire |
| --- | --- |
| `dev` | Contraintes et wheels vérifiées ; outils initiaux exécutés ; Mypy 1.20.2 déclaré et verrouillé, à installer et exécuter |
| `api` | FastAPI 0.165.0, Pydantic 2.14.4 et Uvicorn 0.55.0 verrouillés ; contraintes validées, imports non exécutés |
| `energy` | pandapower 3.5.6, Pyomo 6.11.0, HiGHS 1.16.0 et NetworkX 3.7 verrouillés ; contraintes validées, installation et calculs à vérifier |
| `data` | NumPy 2.4.6, SciPy 1.18.1, Polars 1.44.2, DuckDB 1.5.6 et PyArrow 24.0.0 verrouillés ; contraintes validées, installation et imports à vérifier |
| `ml` | PyTorch 2.15.0, Scikit-learn 1.9.1, LightGBM 4.7.0 et XGBoost 3.4.1 verrouillés ; contraintes validées, exécution à vérifier |
| `gnn` | PyTorch 2.15.0 et PyG 2.8.1 verrouillés ; contraintes validées, opérateurs à qualifier ; sans `pyg-lib`, `torch-scatter` ou `torch-sparse` |
| `copilot` | LangGraph 1.2.24, Qdrant client 1.20.0, Sentence Transformers 5.7.0 et OpenAI 2.54.0 verrouillés ; contraintes validées, chaîne d'inférence non exécutée |
| `mlops` | Groupe vide ; aucune dépendance MLflow ajoutée |

Sources officielles : [pandapower](https://pypi.org/project/pandapower/),
[Pyomo](https://pypi.org/project/pyomo/), [HiGHS](https://pypi.org/project/highspy/),
[PyTorch](https://pypi.org/project/torch/), [LightGBM](https://pypi.org/project/lightgbm/),
[XGBoost](https://pypi.org/project/xgboost/),
[PyG](https://pypi.org/project/torch-geometric/) et
[LangGraph](https://pypi.org/project/langgraph/).
Les versions du tableau sont celles du lockfile actuel. Les liens éditeur ont
servi aux contrôles documentaires du Sprint 0 ; l'audit du Sprint 0.1 repose sur
le lockfile et les métadonnées locales, sans téléchargement.

Le profil recommandé pour les prochains travaux scientifiques est
**`dev + energy + data`**. Les huit groupes peuvent partager un environnement
au niveau des contraintes ; aucun environnement indépendant n'est imposé par
un conflit identifié. Activer les autres groupes seulement selon les besoins.

Dans la configuration verrouillée, **PyTorch 2.15.0 nécessite macOS 14 minimum**
via sa wheel ARM64. Cette exigence concerne aussi les groupes `gnn` et `copilot`,
qui installent PyTorch directement ou transitivement. Le poste inspecté la satisfait.

LightGBM nécessite un runtime OpenMP sous macOS, selon son
[guide d'installation](https://lightgbm.readthedocs.io/en/stable/Installation-Guide.html).
Le fichier du runtime Homebrew est présent localement ; son chargement effectif
reste à tester lors de l'installation du groupe `ml`. Si absent sur un autre
poste, installer `libomp` via Homebrew avant ce groupe, sans compiler implicitement
les bibliothèques. PyTorch/PyG commenceront sur CPU ; la couverture des opérateurs
MPS n'est pas supposée. Les extensions natives PyG seront traitées séparément.

La configuration uv limite la résolution à macOS ARM64 et Linux x86_64/aarch64.
Windows et macOS Intel ne sont pas déclarés compatibles. `required-environments`
exige macOS ARM64 pour les paquets sans distribution source ; cette option ne
prouve pas que toutes les extensions transitives disposent d'une wheel.
uv résout tous les groupes ensemble, même lorsqu'un seul est installé, selon
[sa documentation](https://docs.astral.sh/uv/concepts/projects/dependencies/).

## Commandes exécutées et résultats — historique du Sprint 0

| Commande / contrôle | Résultat |
| --- | --- |
| `uname -m`, `sw_vers`, versions des outils et inspection du dossier | Environnement ci-dessus ; dossier initial vide |
| `uv lock --python 3.12` | Échec réseau/DNS, sans lockfile |
| `uv lock --offline --python 3.12` | Échec : métadonnées manquantes |
| `uv venv --python 3.12 --no-python-downloads` | `.venv` créé à partir du Python existant |
| `uv pip install --offline --no-index --find-links /private/tmp/flexigrid-cached-wheels --python .venv/bin/python 'pytest>=8.3,<10' 'pytest-cov>=6,<8' 'ruff>=0.11,<1'` | Outils de test/lint installés depuis les distributions en cache |
| `uv pip install --offline --no-index --find-links /private/tmp/flexigrid-cached-wheels --python .venv/bin/python -e .` | Package construit puis installé en éditable ; imports vérifiés sans `PYTHONPATH` |
| `.venv/bin/python -m pytest` | **134 tests passent**, couverture des instructions et branches **100 %** |
| `.venv/bin/ruff check .` | Passe |
| `.venv/bin/ruff format --check .` | Passe après formatage |
| `.venv/bin/python -m mypy` | Non exécuté : module absent |
| `uv build --offline --python 3.12 --find-links /private/tmp/flexigrid-cached-wheels --out-dir /private/tmp/flexigrid-dist` | sdist et wheel construits ; métadonnées, licence, absence de dépendance runtime et `py.typed` vérifiés |
| `docker compose --env-file .env.example config --quiet` avec sentinelles publiques | Passe, sans démarrage ni téléchargement d'image |

Les commandes uv locales utilisaient `UV_CACHE_DIR=/private/tmp/flexigrid-uv-cache`
pour ne pas écrire dans le cache global. `.venv`, résultats de couverture et
métadonnées de build sont ignorés par Git. Ces tests vérifient le modèle discret
batterie ; ils ne constituent pas des résultats expérimentaux sur un réseau.

## Contrôles de l'audit — Sprint 0.1

| Commande / contrôle | Résultat |
| --- | --- |
| `uv lock --offline --verbose --dry-run` | Passe ; 145 paquets, aucun changement de lockfile détecté |
| `uv lock --offline --verbose --check` | Passe ; lockfile cohérent avec le projet |
| Lecture des métadonnées et inspection des wheels compatibles | Contraintes validées ; disponibilité locale partielle, selon les quatre niveaux ci-dessus |

Les deux commandes utilisaient `UV_CACHE_DIR=/private/tmp/flexigrid-uv-cache`
et `UV_PYTHON_DOWNLOADS=never`. `--dry-run` et `--check` ont été exécutés
séparément. L'audit n'a installé aucun paquet et n'a pas relancé les tests.

## Installation reproductible et validations restantes

Le lockfile actuel n'a pas besoin d'être régénéré. Sa cohérence peut être
contrôlée sans téléchargement :

```bash
uv lock --offline --check
```

Pour reproduire le profil recommandé, utiliser uv 0.10.4 et CPython 3.12.12
natif ARM64. Les commandes suivantes sont à exécuter ultérieurement, lorsque
les distributions manquantes seront accessibles dans un environnement autorisé :

```bash
uv sync --locked --python 3.12.12 --group dev --group energy --group data
uv run --no-sync pytest
uv run --no-sync ruff check .
uv run --no-sync ruff format --check .
uv run --no-sync mypy
uv build --python 3.12.12
```

Après la synchronisation verrouillée, `--no-sync` exécute les validations dans
ce même environnement sans retirer les groupes optionnels du profil.
L'installation hors ligne de ce profil reste impossible tant que ses distributions
manquantes ne sont pas disponibles dans le cache utilisé.

Conserver `pyproject.toml` et `uv.lock` ensemble. Une future modification explicite
des dépendances nécessitera une nouvelle résolution et une revue du diff.
Ne pas installer tous les groupes simultanément pour vérifier leur résolution.

Pour examiner le plan d'installation d'un groupe sans l'installer :

```bash
uv sync --locked --no-default-groups --group energy --dry-run \
  --no-install-project --no-build --python-platform aarch64-apple-darwin
```

Répéter séparément pour `api`, `data`, `ml`, `gnn` et `copilot`. Un dry-run peut
réussir tout en annonçant des téléchargements nécessaires : il ne prouve pas
la disponibilité complète du cache ni le fonctionnement des imports ou des
bibliothèques système. Le contrôle d'exécution
de chaque groupe devra être réalisé au sprint qui en a besoin. Les modèles
BGE-M3 et LLM restent exclus de cette étape. Aucun serveur llama.cpp n'est compilé.

Les fichiers Compose peuvent être validés indépendamment, sans `.env` réel :

```bash
POSTGRES_PASSWORD=syntax-check-only REDIS_PASSWORD=syntax-check-only \
  QDRANT_API_KEY=syntax-check-only \
  docker compose --env-file .env.example config --quiet
```

Les ports et contrôles de santé ne sont vérifiés que statiquement. Aucun daemon
n'a été interrogé pour affirmer que les services sont sains. Les images et leurs
manifestes ARM64 ne sont pas validés localement. Le workflow CI est préparé pour
Linux et macOS ARM64 (`macos-15`, selon les
[labels GitHub](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)),
mais aucune exécution distante n'a eu lieu.

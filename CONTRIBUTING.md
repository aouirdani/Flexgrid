# Contribuer à FlexiGrid-FR

Utiliser Python 3.12 et uv. Lire les hypothèses scientifiques avant de modifier
un modèle. La procédure d'installation et les limites de vérification sont
décrites dans [docs/environment.md](docs/environment.md).

Créer une branche locale dédiée. Installer uniquement les groupes nécessaires :
`uv sync --locked --group dev`. Avant une proposition de changement :

```bash
uv run --locked pytest
uv run --locked ruff check .
uv run --locked ruff format --check .
uv run --locked mypy
```

Documenter les unités, conventions de signe, hypothèses et limites. Accompagner
les changements de comportement physique de tests de bilan et de faisabilité.
Ne pas corriger silencieusement une action non réalisable. Séparer domaine,
solveurs, infrastructure et interfaces. Pour une nouvelle dépendance, choisir
son groupe, contrôler Python 3.12/ARM64 et régénérer le lockfile avec `uv lock`.
Inclure `pyproject.toml` et `uv.lock` dans la même proposition.

Présenter le problème, le comportement obtenu, les validations réellement
exécutées et les limites. Aucun résultat de benchmark ne doit être inventé.
Les assertions d'originalité exigent une revue bibliographique traçable.
Les données doivent avoir une provenance et des droits de redistribution
vérifiés ; ne pas ajouter de secret, modèle lourd ou données sensibles.

Les contributions sont proposées sous Apache 2.0, selon les conditions de
[LICENSE](LICENSE). Ne contribuer que du contenu que vous êtes autorisé à
partager. Respecter le [code de conduite](CODE_OF_CONDUCT.md).

Le dépôt distant n'est pas encore créé. Les procédures de pull request et les
contacts des mainteneurs seront précisés lors de la publication.

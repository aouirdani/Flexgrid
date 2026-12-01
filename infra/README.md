# Infrastructure

La configuration de développement se trouve dans `../docker-compose.yml`.
Elle prépare PostgreSQL 17, Redis 7 et Qdrant. MLflow est différé. Les contrôles
du Sprint 0 portent sur la configuration ; aucun conteneur ne doit être lancé
automatiquement. Les versions sont explicites, sans tag `latest`.

Les variables obligatoires sont listées dans `../.env.example`. Pour vérifier la
syntaxe sans secrets réels et sans daemon Docker :

```bash
POSTGRES_PASSWORD=syntax-check-only REDIS_PASSWORD=syntax-check-only \
  QDRANT_API_KEY=syntax-check-only \
  docker compose --env-file .env.example config --quiet
```

Ces valeurs sont des sentinelles publiques de validation, pas des identifiants
destinés au démarrage. Le healthcheck Qdrant utilise Bash et `/readyz` pour éviter
une dépendance à curl dans l'image. Le fonctionnement réel des trois healthchecks
reste à vérifier lors d'un démarrage explicitement demandé.

Sources éditeur consultées pour les versions déclarées :
[PostgreSQL](https://hub.docker.com/_/postgres),
[Redis](https://hub.docker.com/_/redis),
[Qdrant](https://github.com/qdrant/qdrant/releases/tag/v1.20.2).
Les manifestes ARM64 et les digests devront être contrôlés avant le premier pull ;
aucune image n'a été téléchargée dans cette session.

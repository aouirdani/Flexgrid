# Sécurité

Le Sprint 0 est un prototype de recherche. Il n'est pas qualifié pour commander
des équipements physiques ni pour garantir une livraison sur un réseau réel.
Aucune version stable ni politique de support à long terme n'est encore annoncée.

Ne pas publier une vulnérabilité exploitable, une donnée protégée ou un secret
dans une issue publique. Après publication sur GitHub, utiliser un signalement
privé via l'onglet Security si les mainteneurs l'ont activé. Si ce canal n'existe
pas, demander un contact privé sans donner les détails exploitables. Aucun
contact ni délai de réponse non confirmé n'est annoncé ici.

Un rapport privé utile décrit la version, l'impact, les étapes de reproduction
et une correction possible, avec des données synthétiques. Ne pas envoyer de
mot de passe réel, de mesure nominative ou de topologie confidentielle.

L'infrastructure Compose est locale : liaison des ports à `127.0.0.1`, réseau
interne, authentification, volumes Docker et secrets dans `.env` ignoré par Git.
Cela ne dispense pas de contrôler les accès au poste et les sauvegardes. Avant
toute exposition distante, prévoir TLS, gestion de secrets, contrôle des accès,
mise à jour des images et audit du déploiement. Les variables de conteneur sont
inspectables par un administrateur Docker ; ce n'est pas un coffre de secrets.

Vérifier régulièrement les versions verrouillées et les avis des éditeurs.
Le code Apache 2.0 et les dépendances/données tierces ont leurs propres licences.

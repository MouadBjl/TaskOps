# TaskOps · Mini-projet DevOps

**Rapport technique et guide de réalisation**  
Mouad Benjelloun · Enseignant : Pr. Mohamed Kouissi

## 01 · Architecture de l’application

TaskOps permet à une équipe de saisir les tâches d’un sprint, de les afficher et de les retirer lorsqu’elles sont terminées. Le sujet laisse le choix de l’application. Trois services suffisent pour démontrer le routage, la persistance et la livraison d’une nouvelle version.

> Navigateur → Nginx (8088 sur l’hôte) → API Node.js (3000) → CouchDB (5984) → volume data

| Service | Responsabilité                                | Fichiers                            |
| ------- | --------------------------------------------- | ----------------------------------- |
| web     | Sert la page et transmet les requêtes /api/   | web/Dockerfile, default.conf, ui.js |
| api     | Valide les titres et traite les requêtes HTTP | api/Dockerfile, server.mjs          |
| db      | Conserve chaque tâche dans un document JSON   | docker-compose.yml, single.ini      |

Compose crée deux réseaux. Le réseau front relie web à api. Le réseau storage relie api à db. Nginx résout le nom api par le DNS Docker. Seul le port web est publié sur la boucle locale. Le navigateur utilise la même origine pour l’interface et les données.

## Contrat de l’API

- GET /api/health lit la base et renvoie le statut et la version.
- POST /api/tasks accepte `{"title":"Tester Slack"}` et renvoie 201 avec un identifiant. Un titre vide ou de plus de 120 caractères donne 400.
- GET /api/tasks renvoie les identifiants et les titres.
- DELETE /api/tasks/{id} lit la révision CouchDB avant suppression. Le bouton Terminer supprime définitivement la tâche.

**Périmètre pédagogique.** L’interface est privée et sans comptes. L’API utilise le compte administrateur de la base pour créer tasks au premier démarrage. Avant toute ouverture publique, prévoir authentification, droits limités, sauvegardes et TLS.

# 02 · Exécution sous Windows 11

Extraire l’archive et ouvrir le dossier TaskOps dans VS Code. Démarrer Docker Desktop en mode conteneurs Linux. Ouvrir PowerShell dans le dossier contenant docker-compose.yml. Le port 8088 évite le port 8080 de Jenkins.

```powershell
docker version
docker compose version
if (!(Test-Path .env)) {
  "DB_PASSWORD=$([guid]::NewGuid().ToString('N'))" |
    Set-Content -Encoding ascii .env
}
docker compose config -q
docker compose up -d --build --wait --wait-timeout 180
docker compose ps
Invoke-RestMethod http://localhost:8088/api/health
```

Ouvrir [l’interface](http://localhost:8088). Ajouter « Préparer la démonstration ». Exécuter les deux commandes suivantes et actualiser. La tâche doit rester visible grâce au volume nommé. Terminer ensuite la tâche.

```powershell
docker compose down
docker compose up -d --wait
```

## Tests et diagnostic

Avec Node.js 24 installé sur Windows, exécuter les tests HTTP isolés puis le scénario réel sur la pile en marche. Le second test crée et retire sa propre tâche.

```powershell
node --test api/server.test.mjs
$env:PORT = "8088"
node smoke.mjs
Remove-Item Env:PORT
docker compose logs --tail 40 api db
```

Compose attend une réponse positive de CouchDB sur `/_up` avant de lancer l’API. Celle-ci vérifie l’accès à la base `tasks` via `/api/health`. Nginx démarre ensuite et son contrôle vérifie la page d’accueil et le relais vers l’API.

Sous Docker Desktop, conserver le montage en lecture seule de `single.ini` dans `/tmp`. Au démarrage, le conteneur copie ce fichier dans `local.d/10-single.ini` avant de lancer CouchDB. Un montage direct en lecture seule sous `/opt/couchdb` peut faire échouer silencieusement le changement de propriétaire effectué par le script de démarrage. Après une modification de `single.ini`, redémarrer le service db pour actualiser la copie.

En cas de panne, vérifier `docker compose ps`, le mot de passe commun, les journaux et le port. Conserver le fichier .env hors de Git. Éviter l’option -v de down sur les données à conserver.

**Ressources.** Vérifier l’espace disponible avec docker system df. Les images, les volumes, SonarQube et les archives Jenkins occupent du disque. Utiliser de préférence des machines de laboratoire pour les services CI.

# 03 · Dépôt et chaîne CI/CD

Créer sur GitHub un dépôt vide nommé taskops, sans initialiser de README. Depuis la copie extraite, vérifier le compte et les fichiers avant le premier envoi.

```powershell
git init -b main
git status --short
git add .github .gitignore .gitattributes api web ansible
git add Jenkinsfile README.md docker-compose.yml single.ini
git add sonar-project.properties smoke.mjs verify.sh
git diff --cached --name-only
git commit -m "Initialiser TaskOps et la livraison continue"
git remote add origin https://github.com/MouadBjl/taskops.git
git push -u origin main
```

## Schéma du pipeline

> Branche ou PR → GitHub Actions → tests HTTP → Compose → test réel  
> PR validée → fusion sur main → webhook GitHub → Jenkins  
> Jenkins → tests et images → SonarQube → décision qualité  
> Succès → archive SHA → Ansible → contrôle HTTP → Slack  
> Échec → arrêt et notification Slack

**GitHub** conserve les versions. **Dependabot** vérifie chaque semaine les références Docker des deux Dockerfiles et les actions du workflow. Examiner les PR proposées. L’image CouchDB définie dans Compose reste à surveiller séparément. L’application utilise uniquement les modules natifs de Node.

**GitHub Actions** exécute verify.sh à chaque push et PR. Le script lance les tests, produit la couverture LCOV, construit les images puis démarre un projet Compose isolé sur le port 18088. smoke.mjs vérifie le SHA et le cycle de vie d’une tâche. Le nettoyage supprime uniquement les volumes du projet de test dédié taskopsci.

**Jenkins** refait les contrôles sur main afin de déployer les images qu’il vient de tester. Actions et Jenkins sont indépendants. Après le premier passage, configurer une règle GitHub sur main exigeant une PR et le contrôle validation avant fusion. Éviter les push directs sur main.

# 04 · Préparer les machines Linux

Utiliser un contrôleur Jenkins existant, un agent Linux dédié et une cible Ubuntu Server 24.04 x86-64 de même architecture. Les adresses du guide sont des exemples. Le contrôleur doit pouvoir joindre l’agent et SonarQube. L’agent doit joindre GitHub, les registres, SonarQube et la cible en SSH.

## Agent Jenkins

Sur un agent Ubuntu 24.04 vierge avec les dépôts Ubuntu et Universe actifs, prévoir Git, Bash, OpenSSL, Docker, Compose v2, Java, SSH, Ansible et Node 24. Exemple pour un compte existant nommé jenkins et une installation Node 24 déjà disponible dans son PATH.

```bash
sudo apt update
sudo apt install -y git openssl openssh-client openjdk-21-jre-headless \
  docker.io docker-compose-v2 ansible-core
sudo systemctl enable --now docker
sudo usermod -aG docker jenkins
```

Reconnecter la session de l’agent après ce changement. Dans Jenkins, créer un nœud permanent avec le label **taskops**, un seul exécuteur et un répertoire accessible au compte. Lancer la commande de connexion affichée par Jenkins sur l’agent. Réserver ce compte aux builds de confiance car l’accès Docker donne de larges privilèges.

```bash
node -v
docker compose version
docker info
ansible-playbook --version
```

## Cible de déploiement

Sur une VM de laboratoire dédiée, prévoir Python 3, SSH, un utilisateur deploy avec sudo non interactif pour ce playbook et une clé dédiée. Installer la clé publique dans son authorized_keys. Conserver la clé privée dans Jenkins. Modifier ansible/hosts.ini avec la bonne IP et le bon utilisateur puis versionner cette modification.

Depuis le compte de l’agent, vérifier l’empreinte SSH avec celle affichée sur la console de la VM avant d’accepter l’hôte. Une première connexion peut ensuite échouer faute de clé locale. Le plugin SSH Agent fournira la clé pendant le job. Ne pas désactiver le contrôle des clés d’hôte.

# 05 · Jenkins, SonarQube et Slack

Installer ou vérifier les extensions Pipeline, Git, GitHub, Credentials Binding, SSH Agent, SonarQube Scanner for Jenkins et Slack Notification. Les noms de menus peuvent varier selon l’installation.

## Analyse et décision qualité

Pour un laboratoire, utiliser un SonarQube existant ou démarrer une instance d’essai sur un hôte Linux disposant des ressources requises. Utiliser un réseau privé filtré et remplacer IP_PRIVEE par l’adresse de cet hôte.

```bash
docker run -d --name sonar-taskops -p IP_PRIVEE:9000:9000 \
  -v sonar_data:/opt/sonarqube/data sonarqube:community
docker logs --tail 50 sonar-taskops
```

1. À la première connexion, changer le mot de passe initial. Créer un projet local de clé **taskops**, lui associer une Quality Gate et générer un jeton d’analyse pour ce projet.
2. Dans Jenkins, enregistrer le jeton en Secret text. Sous System, ajouter le serveur **Sonar**, son URL joignable depuis Jenkins et l’agent, puis sélectionner le jeton. Sous Tools, déclarer SonarScanner CLI nommé **Scanner** avec installation automatique.
3. Dans SonarQube, créer un webhook vers `https://JENKINS/sonarqube-webhook/` avec le slash final. Tester la connectivité depuis SonarQube. Ce retour permet à waitForQualityGate de reprendre. Un refus ou huit minutes sans résultat bloquent la livraison.
4. Le scanner lit sonar-project.properties et coverage.info. Les tests isolés couvrent l’API avec une base simulée. La couverture du navigateur reste à compléter si la règle qualité l’exige. Corriger les problèmes remontés avant de relancer.

## Notifications et secrets

Réutiliser l’intégration Slack du TP. Créer le canal **#taskops**, inviter le bot puis sélectionner le workspace et le jeton du bot dans la configuration Slack Jenkins. Vérifier avec Test Connection. Le Jenkinsfile envoie le début puis le résultat avec le lien du build.

Dans le dossier Jenkins du projet, ajouter **deploy-key** de type SSH Username with private key pour deploy et **taskops-db** de type Secret text. Pour ce dernier, utiliser une valeur aléatoire stable de 32 caractères hexadécimaux, distincte du secret local.

# 06 · Déclenchement et livraison

## Raccorder GitHub à Jenkins

1. Créer un job Pipeline nommé TaskOps. Choisir Pipeline script from SCM, Git, l’URL du dépôt et la branche `*/main`. Pour un dépôt privé, choisir une identité de lecture. Indiquer Jenkinsfile comme chemin.
2. Lancer Build Now une première fois pour enregistrer le déclencheur githubPush. Vérifier le journal du checkout et les étapes. Une exécution réussie déploiera la version sur la VM.
3. Dans GitHub, ouvrir Settings → Webhooks → Add webhook. Utiliser `https://JENKINS/github-webhook/`, application/json, Push events et Active. GitHub doit joindre cet endpoint par HTTPS. Utiliser une passerelle autorisée avec validation de signature et secret partagé configuré des deux côtés. Garder l’administration Jenkins privée.
4. Modifier un libellé sur une branche, ouvrir une PR puis fusionner après validation. Vérifier Recent Deliveries, la réponse HTTP 2xx et le numéro du build déclenché. Une adresse localhost sur GitHub ne désigne pas ton PC.

## Du commit au serveur

Docker save regroupe les images web et api étiquetées avec le SHA Git. Jenkins conserve les cinq derniers builds, archive la livraison compressée et son empreinte SHA-256, puis vérifie cette empreinte. L’image publique couchdb:3 est téléchargée séparément sur la cible. Ce tag peut évoluer.

Ansible installe Docker, active le service, transfère la livraison dans /opt/taskops/SHA, charge les images et écrit un .env privé. Compose utilise le même nom de projet taskops à chaque version pour conserver les données. Le contrôle HTTP compare la version renvoyée au commit. Le lien current est actualisé après succès.

**Repli.** Si le démarrage ou le contrôle échoue, le playbook tente de relancer la dernière version validée et marque le job en échec. Au premier déploiement, aucune version précédente n’existe. Le repli ne restaure pas les données. Conserver les images précédentes et surveiller l’espace de /opt/taskops.

# 07 · Validation et soutenance

Pour consulter la version distante depuis Windows, ouvrir un tunnel avec un compte SSH autorisé sur la VM. Garder cette fenêtre ouverte puis consulter [la version distante](http://127.0.0.1:9088).

```powershell
ssh -N -L 9088:127.0.0.1:8088 deploy@192.168.56.20
```

Dans une deuxième fenêtre, comparer le SHA retourné à celui du build Jenkins et au commit de main sur GitHub.

```powershell
Invoke-RestMethod http://127.0.0.1:9088/api/health
git fetch origin
git rev-parse origin/main
```

## Preuves à joindre après exécution

| Capture                             | Ce qu’elle démontre                     |
| ----------------------------------- | --------------------------------------- |
| GitHub Actions et PR                | Tests automatiques et règle de fusion   |
| Dependabot et historique du webhook | Surveillance et événement push livré    |
| Jenkins et artefacts                | Étapes, SHA et archive téléchargeable   |
| SonarQube                           | Mesures, couverture et décision qualité |
| Ansible et docker compose ps        | Hôte ciblé et services démarrés         |
| Interface, santé et Slack           | Version publiée et notification finale  |

**Démonstration d’échec.** Sur une branche de test, remplacer le statut attendu 201 par 200 dans le test de création. Pousser la branche et observer l’échec d’Actions. Corriger le test avant fusion. Cela démontre le rôle du contrôle obligatoire sans modifier le serveur.

**Diagnostic.** Si Jenkins attend la qualité, consulter les livraisons du webhook SonarQube. Si SSH échoue, contrôler l’inventaire, la clé et sudo. Sur la cible, consulter les journaux depuis le dossier de la version concernée avec `sudo docker compose -p taskops logs --tail 50`. Masquer les secrets avant toute capture.

**État de vérification à la remise.** Les 10 tests HTTP isolés ont réussi sous Node 24. La syntaxe JavaScript et Bash et la lecture YAML ont été vérifiées. La pile Docker, les services externes et le déploiement restent à valider sur l’infrastructure du laboratoire. Aucune capture de réussite distante n’est simulée.

## Automated CI/CD Pipeline

Every push to the main branch triggers the Jenkins pipeline
through a secured GitHub webhook.

The pipeline includes:

- Automated testing and Docker integration
- SonarQube analysis and Quality Gate
- Docker image archiving
- Automated deployment with Ansible
- Slack notifications

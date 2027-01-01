# Récupération des outils Docker
FROM docker:29-cli AS dockercli

# Récupération de Node.js
FROM node:24-bookworm-slim AS nodejs

# Image officielle de l'agent Jenkins
FROM jenkins/inbound-agent:jdk21

# Permissions administrateur pour l'installation
USER root

# Installation des outils nécessaires
RUN apt-get update && apt-get install -y \
    git \
    curl \
    wget \
    unzip \
    ca-certificates \
    openssl \
    openssh-client \
    python3 \
    python3-pip \
    ansible \
    && rm -rf /var/lib/apt/lists/*

# Installation de Node.js et npm
COPY --from=nodejs /usr/local/bin/node /usr/local/bin/node
COPY --from=nodejs /usr/local/lib/node_modules /usr/local/lib/node_modules

RUN ln -sf /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -sf /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# Installation du client Docker et de ses plugins
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=dockercli /usr/local/libexec/docker/cli-plugins/ /usr/local/libexec/docker/cli-plugins/

# Vérification des installations
RUN java -version \
    && node --version \
    && npm --version \
    && git --version \
    && docker --version \
    && docker compose version \
    && ansible --version

# Retour à l'utilisateur Jenkins
USER jenkins

WORKDIR /home/jenkins/agent
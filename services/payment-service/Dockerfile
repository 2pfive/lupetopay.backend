# syntax=docker/dockerfile:1

# ==================================================
# payment-service
# Contexte de build : la racine du dépôt (monorepo).
#   docker build -f services/payment-service/Dockerfile -t lupetopay/payment-service .
# Cibles : development, production (défaut), migrate
# ==================================================


# ==================================================
# BASE
# ==================================================
FROM node:24-bookworm-slim AS base

WORKDIR /app


# ==================================================
# DEPENDENCIES
# Installation des dépendances du monorepo (manifestes seuls : couche mise en cache)
# ==================================================
FROM base AS dependencies

COPY package.json package-lock.json ./

# Manifestes des workspaces
COPY api-gateway/package.json ./api-gateway/package.json

COPY packages/event-bus/package.json ./packages/event-bus/package.json
COPY packages/shared/package.json ./packages/shared/package.json

COPY services/auth-service/package.json ./services/auth-service/package.json
COPY services/partner-service/package.json ./services/partner-service/package.json
COPY services/payment-service/package.json ./services/payment-service/package.json
COPY services/operator-service/package.json ./services/operator-service/package.json
COPY services/notification-service/package.json ./services/notification-service/package.json
COPY services/app-merchant-service/package.json ./services/app-merchant-service/package.json

RUN npm ci


# ==================================================
# DEVELOPMENT
# ==================================================
FROM dependencies AS development

ENV NODE_ENV=development

COPY . .

EXPOSE 3301

CMD ["npm", "run", "dev", "--workspace=payment-service"]


# ==================================================
# BUILDER
# Compilation des packages et du service
# ==================================================
FROM dependencies AS builder

COPY . .

# 1. Paquets partagés (event-bus : bus d'événements RabbitMQ, shared : utilitaires et erreurs)
RUN npm run build --workspace=@lupetopay/event-bus
RUN npm run build --workspace=@app/shared

# 2. Générer le client Prisma (l'URL n'est lue que par la configuration, aucune connexion n'est ouverte)
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    npm run prisma:generate --workspace=payment-service

# 3. Compiler payment-service
RUN npm run build --workspace=payment-service

# En production, @app/shared se charge depuis sa version compilée (en développement : index.ts).
# À faire après la compilation du service, qui lit les types depuis les sources.
RUN npm pkg set main=dist/index.js types=dist/index.d.ts --workspace=@app/shared


# ==================================================
# MIGRATE
# Tâche ponctuelle : migrations Prisma (et seed éventuel) de payment-service
#   docker compose run --rm payment-migrate
# ==================================================
FROM builder AS migrate

WORKDIR /app/services/payment-service

CMD ["npx", "prisma", "migrate", "deploy"]


# ==================================================
# PRODUCTION DEPENDENCIES
# Uniquement les dépendances d'exécution de payment-service
# ==================================================
FROM base AS production-dependencies

COPY package.json package-lock.json ./

COPY api-gateway/package.json ./api-gateway/package.json

COPY packages/event-bus/package.json ./packages/event-bus/package.json
COPY packages/shared/package.json ./packages/shared/package.json

COPY services/auth-service/package.json ./services/auth-service/package.json
COPY services/partner-service/package.json ./services/partner-service/package.json
COPY services/payment-service/package.json ./services/payment-service/package.json
COPY services/operator-service/package.json ./services/operator-service/package.json
COPY services/notification-service/package.json ./services/notification-service/package.json
COPY services/app-merchant-service/package.json ./services/app-merchant-service/package.json

RUN npm ci --omit=dev \
    --workspace=payment-service \
    --include-workspace-root=false


# ==================================================
# PRODUCTION
# ==================================================
FROM production-dependencies AS production

ENV NODE_ENV=production

# Paquets partagés compilés
COPY --from=builder /app/packages/event-bus/package.json ./packages/event-bus/package.json
COPY --from=builder /app/packages/event-bus/dist ./packages/event-bus/dist
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist

# Service compilé
COPY --from=builder /app/services/payment-service/package.json ./services/payment-service/package.json
COPY --from=builder /app/services/payment-service/dist ./services/payment-service/dist

# Le service lit ses clés (keys/api_keys_rsa_public.pem) relativement à son dossier : elles sont montées, jamais copiées.
WORKDIR /app/services/payment-service
RUN chown node:node .
USER node

EXPOSE 3301

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3301/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]

# Déploiement Docker du backend

Chaque service a son `Dockerfile` (`api-gateway/Dockerfile`, `services/<service>/Dockerfile`). Ils ont tous la même structure et se construisent depuis la **racine du dépôt** (monorepo). `docker-compose.yml` assemble la pile complète.

## Contenu de la pile

| Conteneur | Rôle | Port interne | Base |
| --- | --- | --- | --- |
| `api-gateway` | seul point d'entrée, publié sur `GATEWAY_PORT` (3000) | 3000 | |
| `auth-service` | comptes, sessions, clés API | 3300 | `auth_db` |
| `payment-service` | paiements | 3301 | `payment_db` |
| `app-merchant-service` | applications marchandes | 3302 | `app_merchant_db` |
| `notification-service` | notifications, e-mails, webhooks | 3303 | `notification_db` |
| `operator-service` | passerelle MTN MoMo / YabetooPay | 3304 | `operator_db` |
| `partner-service` | KYC et dossiers marchands | 3400 | `partner_db` |
| `postgres` | une base par service | 5432 | |
| `rabbitmq` | bus d'événements (interface sur 15672) | 5672 | |

## Démarrage

```bash
cp .env.docker.example .env      # renseigner les secrets (openssl rand -hex 32)
docker compose build
docker compose up -d
docker compose ps                # tous les services doivent passer « healthy »
```

Les migrations Prisma s'exécutent automatiquement avant chaque service (conteneurs `*-migrate`). Pour en relancer une : `docker compose run --rm auth-migrate`.

## Clés RSA

Les services lisent leurs clés dans `keys/` (relatif à leur dossier). Elles ne sont **jamais copiées dans les images** (`.dockerignore`) : `docker-compose.yml` monte `services/auth-service/keys`, `services/payment-service/keys` et `api-gateway/keys` en lecture seule. Sur un serveur, déposer ces dossiers à côté du compose. Le conteneur tourne avec l'utilisateur `node` (uid 1000) : les fichiers doivent être lisibles par lui.

## Données initiales

Une base neuve est vide. Ce qui reste à charger à la main :

- opérateurs : `docker compose run --rm operator-migrate npm run seed`
- rôles et permissions de l'auth-service : scripts SQL de `packages/scripts/insertions sql/`.

## Cibles de chaque Dockerfile

- `production` (défaut) : image minimale, utilisateur `node`, `HEALTHCHECK` sur `/health`.
- `development` : toutes les dépendances, `npm run dev` du service.
- `migrate` : outils Prisma et sources, pour `prisma migrate deploy` et le seed.

```bash
docker build -f services/payment-service/Dockerfile -t lupetopay/payment-service .
docker build -f services/payment-service/Dockerfile --target migrate -t lupetopay/payment-service-migrate .
```

## À savoir

- `package-lock.json` doit être à jour **et versionné** : les images font `npm ci`, qui échoue si le lockfile ne correspond pas aux `package.json`.
- `@app/shared` est lu en TypeScript en développement (`index.ts`) ; l'image le compile (`dist/`) et pointe `main` dessus (`npm pkg set` dans le builder).
- Un nouveau workspace doit être ajouté à la liste des `COPY .../package.json` de chaque Dockerfile.
- PostgreSQL n'est pas publié sur l'hôte. Pour s'y connecter : `docker compose exec postgres psql -U lupetopay -d auth_db`.

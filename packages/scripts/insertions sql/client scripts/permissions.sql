INSERT INTO client_permissions (id, code, description, created_at)
VALUES
-- =========================
-- ACCOUNT
-- =========================
(gen_random_uuid(), 'client:read', 'Voir compte', now()),
(gen_random_uuid(), 'client:update', 'Modifier compte', now()),

-- =========================
-- MERCHANT PROFILE
-- =========================
(gen_random_uuid(), 'merchant_profile:read', 'Voir profil marchand', now()),
(gen_random_uuid(), 'merchant_profile:update', 'Modifier profil marchand', now()),

-- =========================
-- APPLICATIONS
-- =========================
(gen_random_uuid(), 'app:create', 'Créer application', now()),
(gen_random_uuid(), 'app:read', 'Voir applications', now()),
(gen_random_uuid(), 'app:update', 'Modifier application', now()),
(gen_random_uuid(), 'app:delete', 'Supprimer application', now()),

-- =========================
-- API KEYS
-- =========================
(gen_random_uuid(), 'api_key:create', 'Créer clé API', now()),
(gen_random_uuid(), 'api_key:read', 'Voir clés API', now()),
(gen_random_uuid(), 'api_key:revoke', 'Révoquer clé API', now()),
(gen_random_uuid(), 'api_key:rotate', 'Régénérer clé API', now()),

-- =========================
-- ENVIRONMENTS (SANDBOX / PROD)
-- =========================
(gen_random_uuid(), 'environment:sandbox_access', 'Accès sandbox', now()),
(gen_random_uuid(), 'environment:production_access', 'Accès production', now()),
(gen_random_uuid(), 'environment:request_production', 'Demander production', now()),

-- =========================
-- USAGE / BILLING
-- =========================
(gen_random_uuid(), 'usage:read', 'Voir usage API', now()),
(gen_random_uuid(), 'billing:read', 'Voir facturation', now()),
(gen_random_uuid(), 'billing:pay', 'Paiement', now()),

-- =========================
-- WEBHOOKS
-- =========================
(gen_random_uuid(), 'webhook:create', 'Créer webhook', now()),
(gen_random_uuid(), 'webhook:read', 'Voir webhooks', now()),
(gen_random_uuid(), 'webhook:update', 'Modifier webhook', now()),
(gen_random_uuid(), 'webhook:delete', 'Supprimer webhook', now());
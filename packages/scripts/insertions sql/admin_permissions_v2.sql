-- Permissions de la console d'administration, alignées sur les modules réellement couverts.
-- Rejouable sans risque. Les libellés sont ceux affichés dans l'interface (jamais les codes).
BEGIN;

INSERT INTO admin_permissions (id, code, description, created_at) VALUES
  (gen_random_uuid(), 'dashboard:read',     'Voir le tableau de bord', now()),
  (gen_random_uuid(), 'transaction:read',   'Consulter les transactions de la plateforme', now()),
  (gen_random_uuid(), 'workspace:read',     'Voir les workspaces et leurs membres', now()),
  (gen_random_uuid(), 'workspace:update',   'Suspendre, désactiver ou réactiver un workspace', now()),
  (gen_random_uuid(), 'client:read',        'Voir les comptes utilisateurs', now()),
  (gen_random_uuid(), 'client:update',      'Suspendre, désactiver ou réactiver un compte utilisateur', now()),
  (gen_random_uuid(), 'kyc:read',           'Consulter les dossiers KYC', now()),
  (gen_random_uuid(), 'kyc:review',         'Examiner les pièces et décider des demandes marchandes', now()),
  (gen_random_uuid(), 'kyc_policy:read',    'Voir les profils KYC', now()),
  (gen_random_uuid(), 'kyc_policy:update',  'Créer et modifier les profils KYC et leurs pièces', now()),
  (gen_random_uuid(), 'operator:read',      'Voir les opérateurs de paiement', now()),
  (gen_random_uuid(), 'operator:update',    'Activer, désactiver et configurer les opérateurs', now()),
  (gen_random_uuid(), 'admin:read',         'Voir les administrateurs, les rôles et les permissions', now()),
  (gen_random_uuid(), 'admin:create',       'Créer un administrateur', now()),
  (gen_random_uuid(), 'admin:update',       'Modifier le statut ou le rôle d''un administrateur', now()),
  (gen_random_uuid(), 'security_log:read',  'Consulter les journaux de sécurité et des événements', now())
ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description;

-- permissions sans module correspondant dans la console (création de comptes clients, clés API, suppressions)
DELETE FROM admin_permissions WHERE code IN
  ('client:create', 'client:delete', 'admin:delete', 'api_key:create', 'api_key:read', 'api_key:revoke');

DELETE FROM admin_role_permissions
WHERE admin_role_id IN (SELECT id FROM admin_roles WHERE name IN ('admin', 'support', 'auditor'));

INSERT INTO admin_role_permissions (admin_role_id, admin_permission_id)
SELECT r.id, p.id FROM admin_roles r JOIN admin_permissions p ON p.code IN (
  'dashboard:read', 'transaction:read', 'workspace:read', 'workspace:update', 'client:read', 'client:update',
  'kyc:read', 'kyc:review', 'kyc_policy:read', 'operator:read', 'admin:read', 'admin:create', 'admin:update', 'security_log:read'
) WHERE r.name = 'admin';

INSERT INTO admin_role_permissions (admin_role_id, admin_permission_id)
SELECT r.id, p.id FROM admin_roles r JOIN admin_permissions p ON p.code IN (
  'dashboard:read', 'transaction:read', 'workspace:read', 'client:read', 'kyc:read', 'operator:read'
) WHERE r.name = 'support';

INSERT INTO admin_role_permissions (admin_role_id, admin_permission_id)
SELECT r.id, p.id FROM admin_roles r JOIN admin_permissions p ON p.code IN (
  'dashboard:read', 'transaction:read', 'workspace:read', 'client:read', 'kyc:read', 'kyc_policy:read',
  'operator:read', 'admin:read', 'security_log:read'
) WHERE r.name = 'auditor';

INSERT INTO admin_role_permissions (admin_role_id, admin_permission_id)
SELECT r.id, p.id FROM admin_roles r CROSS JOIN admin_permissions p WHERE r.name = 'super_admin'
ON CONFLICT DO NOTHING;

COMMIT;

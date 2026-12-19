-- Matrice des permissions des rôles marchands. Rejouable sans risque : remplace les
-- attributions des rôles developer et admin, complète celles de super_admin.
BEGIN;

DELETE FROM client_role_permissions
WHERE client_role_id IN (SELECT id FROM client_roles WHERE name IN ('developer', 'admin'));

-- Développeur : lecture seule
INSERT INTO client_role_permissions (client_role_id, client_permission_id)
SELECT r.id, p.id FROM client_roles r
JOIN client_permissions p ON p.code IN (
  'client:read', 'merchant_profile:read', 'app:read', 'api_key:read', 'webhook:read',
  'usage:read', 'billing:read', 'environment:sandbox_access',
  'workspace:read_one', 'workspace_member:read', 'workspace_role:read'
)
WHERE r.name = 'developer';

-- Administrateur : crée et modifie, mais ne supprime pas les applications
INSERT INTO client_role_permissions (client_role_id, client_permission_id)
SELECT r.id, p.id FROM client_roles r
JOIN client_permissions p ON p.code IN (
  'client:read', 'client:update', 'merchant_profile:read', 'merchant_profile:update',
  'app:read', 'app:create', 'app:update',
  'api_key:read', 'api_key:create', 'api_key:revoke', 'api_key:rotate',
  'webhook:read', 'webhook:create', 'webhook:update', 'webhook:delete',
  'usage:read', 'billing:read',
  'environment:sandbox_access', 'environment:production_access', 'environment:request_production',
  'workspace:read_one', 'workspace_member:read', 'workspace_member:add', 'workspace_member:remove',
  'workspace_role:read'
)
WHERE r.name = 'admin';

INSERT INTO client_role_permissions (client_role_id, client_permission_id)
SELECT r.id, p.id FROM client_roles r CROSS JOIN client_permissions p
WHERE r.name = 'super_admin'
ON CONFLICT DO NOTHING;

COMMIT;

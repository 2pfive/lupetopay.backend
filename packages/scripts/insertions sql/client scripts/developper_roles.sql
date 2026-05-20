INSERT INTO client_role_permissions (client_role_id, client_permission_id)
SELECT r.id, p.id
FROM client_roles r
JOIN client_permissions p ON p.code IN (

  'client:read',
  'client:update',

  'merchant_profile:read',
  'merchant_profile:update',

  'app:create',
  'app:read',
  'app:update',
  'app:delete',

  'api_key:create',
  'api_key:read',
  'api_key:revoke',
  'api_key:rotate',

  'usage:read',

  'billing:read',
  'billing:pay',

  'webhook:create',
  'webhook:read',
  'webhook:update',
  'webhook:delete',

  'environment:sandbox_access',
  'environment:production_access',
  'environment:request_production'
)
WHERE r.name = 'developer';
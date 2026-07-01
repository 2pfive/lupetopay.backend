INSERT INTO client_role_permissions (client_role_id, client_permission_id)
SELECT r.id, p.id
FROM client_roles r
JOIN client_permissions p ON p.code IN (

  'client:read',
  'merchant_profile:read',
  'merchant_profile:update',

  'app:read',
  'app:update',

  'api_key:read',
  'api_key:revoke',

  'usage:read',
  'billing:read',

  'environment:approve_production',
  'environment:revoke_production',

  'environment:sandbox_access',
  'environment:production_access',

  'workspace:read_one',
  'workspace_member:add',
  'workspace_member:read',
  'workspace_member:remove'
  'workspace_role:assign',
  'workspace_role:read',
  'workspace_role:delete'
)
WHERE r.name = 'admin';
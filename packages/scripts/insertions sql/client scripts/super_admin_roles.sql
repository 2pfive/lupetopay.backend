INSERT INTO client_role_permissions (client_role_id, client_permission_id)
SELECT r.id, p.id
FROM client_roles r
JOIN client_permissions p
WHERE r.name = 'super_admin';
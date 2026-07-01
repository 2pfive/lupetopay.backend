INSERT INTO client_permissions (id, code, description, created_at)
VALUES
(gen_random_uuid(), 'workspace:create', 'Créer un workspace', now()),
(gen_random_uuid(), 'workspace:read', 'Voir les workspaces', now()),
(gen_random_uuid(), 'workspace:read_one', 'Voir un workspace spécifique', now()),
(gen_random_uuid(), 'workspace:update', 'Modifier un workspace', now()),
(gen_random_uuid(), 'workspace:delete', 'Supprimer un workspace', now()),

(gen_random_uuid(), 'workspace_member:add', 'Ajouter un membre au workspace', now()),
(gen_random_uuid(), 'workspace_member:read', 'Voir les membres du workspace', now()),
(gen_random_uuid(), 'workspace_member:remove', 'Retirer un membre du workspace', now()),

(gen_random_uuid(), 'workspace_role:create', 'Créer un rôle dans un workspace', now()),
(gen_random_uuid(), 'workspace_role:assign', 'Assigner un rôle dans un workspace', now()),
(gen_random_uuid(), 'workspace_role:read', 'Voir les rôles du workspace', now()),
(gen_random_uuid(), 'workspace_role:delete', 'Supprimer un rôle dans le workspace', now())
ON CONFLICT (code) DO NOTHING;
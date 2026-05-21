INSERT INTO client_roles (id, name, description, created_at)
VALUES
(gen_random_uuid(), 'developer', 'Intégrateur API / client marchand', now()),
(gen_random_uuid(), 'admin', 'Support et gestion opérationnelle plateforme', now()),
(gen_random_uuid(), 'super_admin', 'Contrôle total système', now());
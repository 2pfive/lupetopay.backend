-- Exécuté une seule fois, à la première création du volume postgres_data.
-- Une base par microservice : chacun gère son propre schéma Prisma.
CREATE DATABASE auth_db;
CREATE DATABASE partner_db;
CREATE DATABASE payment_db;
CREATE DATABASE app_merchant_db;
CREATE DATABASE notification_db;
CREATE DATABASE operator_db;

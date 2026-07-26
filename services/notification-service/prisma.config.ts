import "dotenv/config";
import { defineConfig } from "prisma/config";
import dotenv from "dotenv";

dotenv.config();

const databaseUrl = process.env["DATABASE_URL"];

if (!databaseUrl) {
    console.error("Impossible de se connecter à la base de données.");
    process.exit(1);
}

export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: {
        path: "prisma/migrations",
    },
    datasource: {
        url: databaseUrl,
    },
});
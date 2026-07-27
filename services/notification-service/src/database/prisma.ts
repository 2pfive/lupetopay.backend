import dotenv from "dotenv";
dotenv.config();

import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";


if (!process.env.DATABASE_URL) {
    throw new Error(
        "DATABASE_URL est introuvable. Vérifie que le fichier .env est bien chargé."
    );
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);

declare global {
    // eslint-disable-next-line no-var
    var prisma: PrismaClient | undefined;
}

export const prisma =
    global.prisma ??
    new PrismaClient({
        adapter,
        log: ["query", "warn", "error"],
    });

if (process.env.NODE_ENV !== "production") {
    global.prisma = prisma;
}

export async function disconnectPrisma(): Promise<void> {
    await prisma.$disconnect();
    await pool.end();
}
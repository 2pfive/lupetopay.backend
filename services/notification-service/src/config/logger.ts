import pino from "pino";

export const logger = pino({
    level: process.env.LOG_LEVEL || "info",
    // Format lisible en développement ; en production, JSON brut (pino-pretty n'est qu'une devDependency).
    transport: process.env.NODE_ENV === "production"
        ? undefined
        : {
            target: "pino-pretty",
            options: {
                colorize: true,
                translateTime: "SYS:standard",
                ignore: "pid,hostname",
            },
        },
});
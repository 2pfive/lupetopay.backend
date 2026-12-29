import dotenv from "dotenv";

dotenv.config();

export const env = {
    PORT: Number(process.env.PORT) || 3004,

    SMTP_HOST: process.env.SMTP_HOST || "",
    SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
    SMTP_USER: process.env.SMTP_USER || "",
    SMTP_PASSWORD: process.env.SMTP_PASSWORD || "",
    SMTP_FROM: process.env.SMTP_FROM || "",
};

export const services = {
    internalSecret: process.env.INTERNAL_SERVICE_SECRET || "",
    appMerchantUrl: (process.env.APP_MERCHANT_SERVICE_URL || "http://localhost:3302").replace(/\/+$/, ""),
    authUrl: (process.env.AUTH_SERVICE_URL || "http://localhost:3300").replace(/\/+$/, ""),
    /** Interface marchande : base des liens placés dans les e-mails. */
    clientUrl: (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, ""),
};

import dotenv from "dotenv"
import path from "path"
import fs from "fs"
import { EventBus } from "@lupetopay/event-bus"

dotenv.config()
const PRIVATE_KEY = fs.readFileSync(path.join(process.cwd(), 'keys/admin_lupeto_pay_key_private.pem'), "utf8")
const PUBLIC_KEY = fs.readFileSync(path.join(process.cwd(), 'keys/admin_lupeto_pay_key_public.pem'), "utf8")
const API_KEY_PRIVATE_KEY = fs.readFileSync(path.join(process.cwd(), 'keys/api_keys_rsa_private.pem'), "utf8")
const API_KEY_PUBLIC_KEY = fs.readFileSync(path.join(process.cwd(), 'keys/api_keys_rsa_public.pem'), "utf8")
// console.log(PRIVATE_KEY);

export const config = {
    saltRounds: Number(process.env.SALT_ROUND) || 10,
    jwt_secret_key: process.env.AUTH_JWT_SECRET || '',
    admin_private_key: PRIVATE_KEY,
    admin_public_key: PUBLIC_KEY,
    refresh_secret: process.env.REFRESH_SECRET,
    google_client_id: process.env.GOOGLE_CLIENT_ID,
    google_client_secret: process.env.GOOGLE_CLIENT_SECRET,
    api_key_jwt_passphrase: process.env.API_KEYS_JWT_PASSPHRASE,
    api_key_private_key: API_KEY_PRIVATE_KEY,
    api_key_public_key: API_KEY_PUBLIC_KEY,
    internal_service_secret: process.env.INTERNAL_SERVICE_SECRET,
    app_service_url: process.env.APP_SERVICE_URL,
    partner_service_url: process.env.PARTNER_SERVICE_URL,
    client_url: process.env.CLIENT_URL || "http://localhost:5173",
    // console d'administration : liens envoyés aux administrateurs
    admin_url: process.env.ADMIN_URL || "http://localhost:5174"
}


export const eventBus=new EventBus()
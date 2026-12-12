import dotenv from "dotenv"
// import path from "path"
// import fs from "fs"

dotenv.config()

export const config={
    server_port:Number(process.env.SERVER_PORT) || 3302,
    auth_service_url: process.env.AUTH_SERVICE_URL,
    partner_service_url:process.env.PARTNER_SERVICE_URL,
    internal_service_secret: process.env.INTERNAL_SERVICE_SECRET,
    notification_service_url: (process.env.NOTIFICATION_SERVICE_URL || "http://localhost:3303").replace(/\/+$/, ""),
    client_url: process.env.CLIENT_URL || "http://localhost:5173"
}

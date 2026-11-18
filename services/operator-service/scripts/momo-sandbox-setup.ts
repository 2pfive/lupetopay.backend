/**
 * Prépare les identifiants MTN MoMo de la sandbox (produit Collection) :
 *   1. vérifie que l'API User (MOMO_SANDBOX_COLLECTION_API_USER) existe, sinon la crée ;
 *   2. génère une API Key et l'écrit dans .env (jamais affichée) ;
 *   3. vérifie que le couple API User / API Key permet d'obtenir un token.
 *
 * Usage : npm run momo:sandbox-setup
 * Attention : chaque exécution génère une NOUVELLE API Key (l'ancienne n'est plus
 * utilisée par le service). Sandbox uniquement : en production, MTN fournit les accès.
 */
import fs from "fs";
import path from "path";
import axios from "axios";
import dotenv from "dotenv";

const envPath = path.resolve(process.cwd(), ".env");
dotenv.config({ path: envPath });

const baseUrl = (process.env.MOMO_SANDBOX_BASE_URL || "https://sandbox.momodeveloper.mtn.com").replace(/\/+$/, "");
const subscriptionKey = process.env.MOMO_SANDBOX_COLLECTION_SUBSCRIPTION_KEY || "";
const apiUser = process.env.MOMO_SANDBOX_COLLECTION_API_USER || "";
const callbackHost = process.env.MOMO_SANDBOX_CALLBACK_HOST || "localhost";

function writeEnv(key: string, value: string) {
    let content = fs.readFileSync(envPath, "utf8");
    const line = `${key}=${value}`;
    const pattern = new RegExp(`^${key}=.*$`, "m");
    content = pattern.test(content) ? content.replace(pattern, line) : `${content.trimEnd()}\n${line}\n`;
    fs.writeFileSync(envPath, content);
}

async function main() {
    if (!subscriptionKey || !apiUser) {
        throw new Error("MOMO_SANDBOX_COLLECTION_SUBSCRIPTION_KEY et MOMO_SANDBOX_COLLECTION_API_USER doivent être renseignés dans .env");
    }
    const headers = { "Ocp-Apim-Subscription-Key": subscriptionKey };

    // 1. API User
    try {
        const { data } = await axios.get(`${baseUrl}/v1_0/apiuser/${apiUser}`, { headers });
        console.log(`✔ API User existante (${data.targetEnvironment}, callback host : ${data.providerCallbackHost})`);
    } catch (error: any) {
        if (error.response?.status !== 404) throw error;
        await axios.post(`${baseUrl}/v1_0/apiuser`, { providerCallbackHost: callbackHost }, {
            headers: { ...headers, "X-Reference-Id": apiUser, "Content-Type": "application/json" },
        });
        console.log(`✔ API User créée (callback host : ${callbackHost})`);
    }

    // 2. API Key
    const { data } = await axios.post(`${baseUrl}/v1_0/apiuser/${apiUser}/apikey`, null, { headers });
    if (!data?.apiKey) throw new Error("Réponse MoMo sans apiKey");
    writeEnv("MOMO_SANDBOX_COLLECTION_API_KEY", data.apiKey);
    console.log("✔ API Key générée et enregistrée dans .env (MOMO_SANDBOX_COLLECTION_API_KEY)");

    // 3. Token
    const basic = Buffer.from(`${apiUser}:${data.apiKey}`).toString("base64");
    const token = await axios.post(`${baseUrl}/collection/token/`, null, {
        headers: { ...headers, Authorization: `Basic ${basic}` },
    });
    console.log(`✔ Token Collection obtenu (expire dans ${token.data.expires_in} s)`);
}

main().catch((error) => {
    const status = error.response?.status;
    console.error(`✖ ${status ? `HTTP ${status} — ` : ""}${error.response?.data?.message ?? error.message}`);
    process.exit(1);
});

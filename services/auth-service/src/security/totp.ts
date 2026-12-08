import crypto from "node:crypto";
import { config } from "../config/config";

/**
 * TOTP (RFC 6238) : HMAC-SHA1, pas de 30 s, 6 chiffres — compatible Google Authenticator,
 * Microsoft Authenticator, 1Password, Authy…
 */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;
/** Tolérance d'horloge : un pas avant et un pas après. */
const WINDOW = 1;

export function generateSecret(bytes = 20): string {
    return base32Encode(crypto.randomBytes(bytes));
}

export function base32Encode(buffer: Buffer): string {
    let bits = 0;
    let value = 0;
    let out = "";
    for (const byte of buffer) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += BASE32[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
    return out;
}

export function base32Decode(input: string): Buffer {
    const clean = input.replace(/=+$/, "").replace(/\s+/g, "").toUpperCase();
    let bits = 0;
    let value = 0;
    const out: number[] = [];
    for (const char of clean) {
        const index = BASE32.indexOf(char);
        if (index === -1) throw new Error("Secret base32 invalide");
        value = (value << 5) | index;
        bits += 5;
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
    }
    return Buffer.from(out);
}

export function hotp(secret: string, counter: number): string {
    const buffer = Buffer.alloc(8);
    buffer.writeBigUInt64BE(BigInt(counter));
    const hmac = crypto.createHmac("sha1", base32Decode(secret)).update(buffer).digest();
    const offset = hmac[hmac.length - 1] & 0xf;
    const binary = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
    return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

export function currentStep(now = Date.now()): number {
    return Math.floor(now / 1000 / STEP_SECONDS);
}

/**
 * Vérifie un code. Retourne le pas de temps correspondant (à mémoriser pour refuser le rejeu)
 * ou null. `lastUsedStep` : tout pas inférieur ou égal est refusé.
 */
export function verifyTotp(secret: string, code: string, lastUsedStep?: number | null, now = Date.now()): number | null {
    const candidate = String(code ?? "").replace(/\s+/g, "");
    if (!/^\d{6}$/.test(candidate)) return null;

    const step = currentStep(now);
    for (let delta = -WINDOW; delta <= WINDOW; delta++) {
        const counter = step + delta;
        if (lastUsedStep != null && counter <= lastUsedStep) continue;
        const expected = Buffer.from(hotp(secret, counter));
        if (crypto.timingSafeEqual(expected, Buffer.from(candidate))) return counter;
    }
    return null;
}

export function buildOtpauthUrl(secret: string, accountEmail: string, issuer = "LupetoPay"): string {
    const label = encodeURIComponent(`${issuer}:${accountEmail}`);
    const params = new URLSearchParams({ secret, issuer, algorithm: "SHA1", digits: String(DIGITS), period: String(STEP_SECONDS) });
    return `otpauth://totp/${label}?${params.toString()}`;
}

// ----- chiffrement du secret au repos (AES-256-GCM) -----

function encryptionKey(): Buffer {
    const material = process.env.TWO_FACTOR_ENCRYPTION_KEY || config.refresh_secret;
    if (!material) throw new Error("TWO_FACTOR_ENCRYPTION_KEY (ou REFRESH_SECRET) est requis pour la 2FA");
    return crypto.createHash("sha256").update(`lupetopay:2fa:${material}`).digest();
}

export function encryptSecret(secret: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
    return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64")).join(".");
}

export function decryptSecret(payload: string): string {
    const [iv, tag, encrypted] = payload.split(".").map((part) => Buffer.from(part, "base64"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

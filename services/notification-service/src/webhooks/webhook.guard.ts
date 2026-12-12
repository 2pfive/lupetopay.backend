import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

/** Adresses non publiques : un webhook ne doit jamais atteindre le réseau interne de la plateforme. */
export function isPrivateAddress(address: string): boolean {
    if (net.isIPv4(address)) {
        const [a, b] = address.split(".").map(Number);
        return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
            || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
    }
    if (net.isIPv6(address)) {
        const ip = address.toLowerCase();
        if (ip === "::1" || ip === "::") return true;
        if (ip.startsWith("::ffff:")) return isPrivateAddress(ip.slice(7));
        return /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip);
    }
    return true;
}

export class WebhookTargetError extends Error { }

/**
 * Agent HTTP(S) qui vérifie l'adresse **au moment de la connexion** : une URL qui résout vers une
 * adresse publique à la création puis vers une adresse interne ensuite (DNS rebinding) est refusée.
 */
export function guardedAgents(allowPrivate: boolean) {
    const lookup: net.LookupFunction = (hostname, options, callback) => {
        dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
            if (error) return callback(error, "", 4);
            const list = addresses as dns.LookupAddress[];
            const blocked = list.find((entry) => isPrivateAddress(entry.address));
            if (blocked && !allowPrivate) {
                return callback(new WebhookTargetError(`Adresse interne refusée pour un webhook (${blocked.address})`) as NodeJS.ErrnoException, "", 4);
            }
            const first = list[0];
            if (options.all) return (callback as any)(null, list);
            callback(null, first.address, first.family);
        });
    };
    return { httpAgent: new http.Agent({ lookup }), httpsAgent: new https.Agent({ lookup }) };
}

/** Adresses internes tolérées uniquement si WEBHOOK_ALLOW_PRIVATE=true (tests en local). */
export const privateTargetsAllowed = () => process.env.WEBHOOK_ALLOW_PRIVATE === "true";

/**
 * Contrôle statique de l'URL : en production, https obligatoire ; une adresse IP écrite telle quelle
 * dans l'URL est vérifiée ici, car Node n'appelle pas la résolution DNS pour une adresse littérale
 * (l'agent ci-dessus ne protège que les noms de domaine).
 */
export function assertWebhookUrl(rawUrl: string, environment: string): URL {
    let url: URL;
    try {
        url = new URL(rawUrl);
    } catch {
        throw new WebhookTargetError("URL de webhook invalide");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new WebhookTargetError("Seuls http et https sont acceptés");
    if (environment === "PRODUCTION" && url.protocol !== "https:") {
        throw new WebhookTargetError("URL de webhook non sécurisée : https est obligatoire en production");
    }
    if (url.username || url.password) throw new WebhookTargetError("L'URL du webhook ne doit pas contenir d'identifiants");

    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && isPrivateAddress(host) && !privateTargetsAllowed()) {
        throw new WebhookTargetError(`Adresse interne refusée pour un webhook (${host})`);
    }
    return url;
}

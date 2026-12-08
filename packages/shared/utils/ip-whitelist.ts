import net from "node:net";

/**
 * Whitelist d'adresses IP : adresse IPv4/IPv6 seule ou plage CIDR (192.168.1.0/24).
 * Utilisé à l'enregistrement (validation, normalisation) et à l'appel de l'API de paiement.
 */

export interface WhitelistEntry {
    /** valeur normalisée à stocker */
    value: string;
    family: "ipv4" | "ipv6";
    /** longueur du préfixe pour une plage, absent pour une adresse seule */
    prefix?: number;
}

/** Retire le préfixe « ::ffff: » des adresses IPv4 vues par une socket IPv6. */
export function normalizeIp(raw: string): string {
    const ip = raw.trim().toLowerCase();
    const mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    return mapped ? mapped[1] : ip;
}

/**
 * Analyse une entrée saisie. Lève une Error au message affichable si elle est invalide.
 * Une plage couvrant tout Internet (/0) est refusée : elle annulerait la protection.
 */
export function parseWhitelistEntry(raw: string): WhitelistEntry {
    const input = typeof raw === "string" ? raw.trim() : "";
    if (!input) throw new Error("L'adresse IP est requise");

    const [address, prefixPart, ...rest] = input.split("/");
    if (rest.length > 0) throw new Error("Format invalide : utilisez une adresse IP ou une plage CIDR (ex. 197.214.0.0/24)");

    const ip = normalizeIp(address);
    const version = net.isIP(ip);
    if (version === 0) throw new Error(`« ${address} » n'est pas une adresse IPv4 ou IPv6 valide`);
    const family = version === 4 ? "ipv4" : "ipv6";

    if (prefixPart === undefined) return { value: ip, family };

    if (!/^\d{1,3}$/.test(prefixPart)) throw new Error("Le préfixe CIDR doit être un nombre (ex. /24)");
    const prefix = Number(prefixPart);
    const max = version === 4 ? 32 : 128;
    if (prefix > max) throw new Error(`Le préfixe CIDR doit être compris entre 1 et ${max}`);
    if (prefix === 0) throw new Error("Une plage /0 autoriserait toutes les adresses : elle est refusée");

    return { value: `${ip}/${prefix}`, family, prefix };
}

/** Vrai si `clientIp` correspond à au moins une entrée. Une entrée illisible n'autorise rien. */
export function isIpAllowed(clientIp: string | undefined | null, entries: string[]): boolean {
    if (!clientIp) return false;
    const ip = normalizeIp(clientIp);
    const version = net.isIP(ip);
    if (version === 0) return false;

    const list = new net.BlockList();
    for (const raw of entries) {
        try {
            const entry = parseWhitelistEntry(raw);
            if (entry.prefix === undefined) list.addAddress(entry.value.split("/")[0], entry.family);
            else list.addSubnet(entry.value.split("/")[0], entry.prefix, entry.family);
        } catch {
            // entrée corrompue : ignorée, jamais traitée comme « tout autoriser »
        }
    }
    return list.check(ip, version === 4 ? "ipv4" : "ipv6");
}

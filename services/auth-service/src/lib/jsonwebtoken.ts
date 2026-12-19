import jwt from "jsonwebtoken"
import crypto from "crypto"
import { config } from "../config/config"
import { AppError } from "@app/shared"

/**
 * Fabrication et protection des jetons de l'auth-service.
 *
 * Trois sortes de jetons, trois usages distincts :
 *
 * | Jeton                | Fonction               | Durée   | Format            | Stocké en base ?       |
 * |----------------------|------------------------|---------|-------------------|------------------------|
 * | Jeton d'accès        | generateToken          | 15 min  | JWT signé RS256   | non (stateless)        |
 * | Jeton de clé API     | generateApiKeyToken    | 15 min  | JWT signé RS256   | non (stateless)        |
 * | Jeton de rafraîchis. | generateRefreshToken   | 48 h    | 128 car. aléatoires | oui, **haché** (hashToken) |
 *
 * Les JWT sont signés avec une clé privée RSA ; le gateway et le payment-service les
 * vérifient avec la clé publique correspondante, sans jamais pouvoir en fabriquer.
 */

/**
 * Jeton d'accès des comptes (client et admin) : prouve l'identité et embarque les rôles et
 * permissions (`{ payload: { account_id, roles, permissions, account_type } }`).
 * Courte durée (15 min) car il ne peut pas être révoqué : après un changement de rôle ou
 * une suspension, il reste valable jusqu'à expiration, d'où la révocation des refresh tokens.
 *
 * Clé privée : `admin_private_key`, chiffrée par la passphrase `AUTH_JWT_SECRET`.
 */
export const generateToken = async (payload: any) => {

    const encryptedKey = config.admin_private_key
    // console.log(encryptedKey);

    if(!config.jwt_secret_key){
        throw new AppError('passphrase absent',400)
    }
    const privateKey = crypto.createPrivateKey({
        key: encryptedKey,
        format: 'pem',
        passphrase: config.jwt_secret_key
    })

    const token = jwt.sign({ payload }, privateKey, { algorithm: 'RS256', expiresIn: '15m' })

    return token
}

/**
 * Jeton remis à un **marchand** après `POST /auth/api-keys/token` (échange key/secret
 * contre un token). Il identifie l'application appelante (`api_key_id`, `application_id`,
 * `environment`) et est présenté en `Authorization: Bearer` à l'API de paiement.
 *
 * Il utilise une paire de clés RSA **différente** de celle des comptes (`api_key_*`) :
 * un jeton de clé API ne peut donc jamais être pris pour un jeton de compte, et inversement.
 * Le payment-service le vérifie avec `api_keys_public_key`.
 */
export const generateApiKeyToken = async (payload: any) => {

    if (!config.api_key_jwt_passphrase) {
        throw new AppError('passphrase absent', 400)
    }

    const privateKey = crypto.createPrivateKey({
        key: config.api_key_private_key,
        format: 'pem',
        passphrase: config.api_key_jwt_passphrase
    })

    const token = jwt.sign({ payload }, privateKey, { algorithm: 'RS256', expiresIn: '15m' })

    return token
}

/**
 * Jeton de rafraîchissement : une chaîne aléatoire de 64 octets (128 caractères hex), sans
 * aucune information dedans. Il sert à obtenir un nouveau jeton d'accès quand celui-ci
 * expire, sans redemander le mot de passe.
 *
 * Retourne DEUX valeurs, à ne jamais confondre :
 * - `token`     : la valeur en clair, envoyée au navigateur (cookie httpOnly `REFRESH_TOKEN`) ;
 * - `tokenHash` : son empreinte, la seule chose enregistrée en base (`refresh_tokens.token`).
 *
 * Ainsi, quelqu'un qui lit la base ne peut pas se faire passer pour un utilisateur : il n'a
 * que des empreintes, inutilisables telles quelles.
 */
export const generateRefreshToken = () => {
    const token = crypto.randomBytes(64).toString("hex");

    const tokenHash = hashToken(token)

    return {
        token,       // à envoyer au client
        tokenHash    // à stocker en DB
    };
};

/**
 * Empreinte d'un jeton : HMAC-SHA256 du jeton avec le secret serveur `REFRESH_SECRET`.
 * Fonction **déterministe** : le même jeton donne toujours la même empreinte, ce qui permet
 * de retrouver une ligne par recherche exacte (`WHERE token = hashToken(cookie)`).
 *
 * Utilisée pour tout jeton secret à usage unique ou à durée limitée qu'on doit pouvoir
 * retrouver sans le stocker en clair :
 * - les refresh tokens (connexion, rotation, déconnexion, liste des sessions actives) ;
 * - les jetons de réinitialisation de mot de passe (`password_reset_tokens.token_hash`).
 *
 * Pourquoi un HMAC avec secret plutôt qu'un simple SHA-256 ? Un SHA-256 seul se calcule par
 * n'importe qui : une base volée permettrait de vérifier des jetons devinés. Avec la clé
 * `REFRESH_SECRET`, les empreintes ne sont pas reproductibles sans accès au serveur.
 * (Pas de bcrypt/argon2 : ces jetons sont aléatoires et longs, donc impossibles à deviner,
 * et il faut pouvoir les chercher en base, ce que le sel aléatoire de bcrypt interdit.)
 *
 * ⚠ Changer `REFRESH_SECRET` invalide toutes les empreintes existantes : tous les refresh
 * tokens et liens de réinitialisation en cours cessent de fonctionner (tout le monde doit se
 * reconnecter). Le module 2FA s'en sert aussi comme clé de repli (voir security/totp.ts).
 */
export const hashToken = (token: string): string => {
    if (!token) {
        throw new Error("token requis");
    }

    return crypto
        .createHmac("sha256", config.refresh_secret!)
        .update(token)
        .digest("hex");
};

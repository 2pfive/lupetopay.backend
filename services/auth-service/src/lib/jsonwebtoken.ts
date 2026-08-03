import jwt from "jsonwebtoken"
import crypto from "crypto"
import { config } from "../config/config"
import { AppError } from "@app/shared"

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

export const generateApiKeyToken = async (payload: any) => {

    if (!config.api_key_jwt_passphrase) {
        throw new AppError('passphrase absent', 400)
    }

    const privateKey = crypto.createPrivateKey({
        key: config.api_key_private_key,
        format: 'pem',
        passphrase: config.api_key_jwt_passphrase
    })

    const token = jwt.sign({ payload }, privateKey, { algorithm: 'RS256', expiresIn: '1h' })

    return token
}

export const generateRefreshToken = () => {
    const token = crypto.randomBytes(64).toString("hex");

    const tokenHash = hashToken(token)

    return {
        token,       // à envoyer au client
        tokenHash    // à stocker en DB
    };
};

export const hashToken = (token: string): string => {
    if (!token) {
        throw new Error("token requis");
    }

    return crypto
        .createHmac("sha256", config.refresh_secret!)
        .update(token)
        .digest("hex");
};
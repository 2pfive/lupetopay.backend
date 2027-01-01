import bcrypt from "bcrypt"
import { config } from "../config/config"
import { CreateUserDTO } from "../types";
import crypto from "crypto";
import { createApiResponse,AppError } from "@app/shared";
import {Response} from "express"

/** Règle de l'inscription, reprise par tous les changements de mot de passe des marchands. */
export const PASSWORD_MIN_LENGTH = 6;

export const assertPasswordRule = (password: string) => {
    if (password.length < PASSWORD_MIN_LENGTH) {
        throw new AppError(`Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`, 400);
    }
};

export const validateCreateUser = (data: CreateUserDTO) => {
    const errors: string[] = [];

    if (!data.email || !data.email.includes("@")) {
        errors.push("Email invalide");
    }

    if (!data.firstname || data.firstname.length < 2) {
        errors.push("Firstname trop court");
    }

    if (!data.lastname || data.lastname.length < 2) {
        errors.push("Lastname trop court");
    }

    if (!data.telephone || data.telephone.length < 6) {
        errors.push("Telephone invalide");
    }

    if (data.password && data.password.length < PASSWORD_MIN_LENGTH) {
        errors.push(`Password trop court (min ${PASSWORD_MIN_LENGTH} caractères)`);
    }

    return errors
};


export const hashPassword = async (pswd: string) => {
    const hashed = await bcrypt.hash(pswd, config.saltRounds)
    return hashed
}

export const comparePasswords = async (hashed_pswd: string, plain_pwsd: string) => {
    const is_same = await bcrypt.compare(plain_pwsd, hashed_pswd)
    return is_same
}


// pour générer un mot de passe temporaire
export const generateTemporaryPassword = (length = 10): string => {
    return crypto.randomBytes(length)
        .toString("base64")
        .slice(0, length);
};

export const handleApiResponseError = (error: any, res: Response) => {
    logger.error(JSON.stringify(error))
    if (error instanceof AppError) {

        return res.status(error.statusCode).json(
            createApiResponse(
                false,
                null,
                error.message,
                undefined,
                error.errorCode
            )
        );
    }

    return res.status(500).json(
        createApiResponse(
            false,
            null,
            "Internal server error"
        )
    );
}

export const logger = {
    info: (message: string, meta?: any) => {
        console.log(`[INFO] ${new Date().toISOString()} - ${message}`, meta || "");
    },

    error: (message: string, error?: any) => {
        console.error(`[ERROR] ${new Date().toISOString()} - ${message}`);
        if (error) console.error(error);
    },

    warn: (message: string, meta?: any) => {
        console.warn(`[WARN] ${new Date().toISOString()} - ${message}`, meta || "");
    }
};
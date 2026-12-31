import rateLimit from "express-rate-limit";

export const LimitSignup = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 tentatives par IP
    message: {
        error: "trop de tentatives d'insctiption. Réessayez dans 15 minutes"
    },
    standardHeaders: true,
    legacyHeaders: false
})


export const LimitLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: {
        error: "trop de tentatives de connexion. Réessayez dans 15 minutes"
    },
    standardHeaders: true,
    legacyHeaders: false
})


export const LimitServer = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 100,
    message: {
        error: "Trop de requêtes. Réessayez dans 1 minute."
    },
    standardHeaders: true,
    legacyHeaders: false
})


export const LimitLupetoAPI = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: {
        error: "Trop de requêtes sur cet ip. Réessayez dans 15 minutes."
    },
    standardHeaders: true,
    legacyHeaders: false
})

/** Demande d'un lien : freine l'envoi d'e-mails en masse. */
export const LimitForgotPassword = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: {
        success: false,
        message: "Trop de demandes de lien. Réessayez dans 15 minutes."
    },
    standardHeaders: true,
    legacyHeaders: false
})


/** Réinitialisation : seuls les échecs comptent (le jeton, aléatoire et long, ne se devine pas). */
export const LimitResetPassword = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    skipSuccessfulRequests: true,
    message: {
        success: false,
        message: "Trop d'essais infructueux. Réessayez dans 15 minutes."
    },
    standardHeaders: true,
    legacyHeaders: false
})

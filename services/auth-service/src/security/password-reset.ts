import crypto from "crypto";
import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { AppError } from "@app/shared";
import { config, eventBus } from "../config/config";
import { prisma } from "../lib/prisma.client";
import { hashToken } from "../lib/jsonwebtoken";
import { hashPassword, assertPasswordRule } from "../lib/helper";

/**
 * Mot de passe oublié (marchands et administrateurs).
 *
 * 1. `request` : envoie par e-mail un lien à usage unique ; seule l'empreinte du jeton est en base.
 * 2. `reset`   : le jeton est consommé, le mot de passe remplacé et toutes les sessions fermées.
 *
 * La double authentification n'est pas touchée : elle reste exigée à la connexion suivante.
 */
export type AccountType = "admin" | "client";

const TTL_MINUTES = 30;
const RESEND_AFTER_MS = 60_000;
/** Administrateurs : comptes à privilèges, règle plus stricte que l'inscription marchande. */
const ADMIN_MIN_LENGTH = 12;
const INVALID_LINK = "Ce lien est invalide ou a expiré : demandez-en un nouveau.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseAccountType(value: unknown): AccountType {
    if (value === "admin" || value === "client") return value;
    throw new AppError("Type de compte invalide", 400);
}

async function findActiveAccount(email: string, accountType: AccountType) {
    const find = (value: string) => accountType === "admin"
        ? prisma.adminAccount.findUnique({ where: { email: value } })
        : prisma.clientAccount.findUnique({ where: { email: value } });

    const account = await find(email) ?? await find(email.toLowerCase());
    return account?.status === "ACTIVE" ? account : null;
}

export class PasswordResetService {

    /**
     * Retourne l'identifiant du compte si un lien est parti, sinon null. L'appelant ne doit pas
     * le révéler : la réponse HTTP est la même que le compte existe ou non.
     */
    static async request(email: string, accountType: AccountType) {
        const account = await findActiveAccount(email, accountType);
        if (!account) return null;

        // anti-spam : un lien par minute et par compte
        const recent = await prisma.passwordResetToken.findFirst({
            where: {
                account_id: account.id,
                account_type: accountType,
                created_at: { gt: new Date(Date.now() - RESEND_AFTER_MS) },
            },
        });
        if (recent) return null;

        const token = crypto.randomBytes(32).toString("hex");

        // un nouveau lien annule les précédents
        await prisma.$transaction([
            prisma.passwordResetToken.deleteMany({ where: { account_id: account.id, account_type: accountType } }),
            prisma.passwordResetToken.create({
                data: {
                    account_id: account.id,
                    account_type: accountType,
                    token_hash: hashToken(token),
                    expires_at: new Date(Date.now() + TTL_MINUTES * 60_000),
                },
            }),
        ]);

        const baseUrl = accountType === "admin" ? config.admin_url : config.client_url;
        const url = new URL("/reinitialiser-mot-de-passe", baseUrl);
        url.searchParams.set("id", account.id);
        url.searchParams.set("token", token);

        try {
            await eventBus.publish(EventFactory.create(ROUTING_KEYS.NOTIFICATION.EMAIL, SERVICES.AUTH, {
                template: "password-reset",
                recipient: account.email,
                recipient_name: `${account.firstname} ${account.lastname}`,
                subject: "Réinitialisation de votre mot de passe LupétoPay",
                reset_url: url.toString(),
                expires_in_minutes: TTL_MINUTES,
            }));
        } catch (error) {
            // lien non envoyé : on le retire pour qu'une nouvelle demande soit possible tout de suite
            await prisma.passwordResetToken.deleteMany({ where: { token_hash: hashToken(token) } });
            throw error;
        }

        return account.id;
    }

    static async reset(accountId: unknown, token: unknown, newPassword: unknown, accountType: AccountType) {
        if (typeof accountId !== "string" || typeof token !== "string" || typeof newPassword !== "string"
            || !UUID.test(accountId) || !token) {
            throw new AppError(INVALID_LINK, 400);
        }

        if (accountType === "client") {
            assertPasswordRule(newPassword);
        } else if (newPassword.length < ADMIN_MIN_LENGTH || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
            throw new AppError(`Le mot de passe doit contenir au moins ${ADMIN_MIN_LENGTH} caractères, dont une lettre et un chiffre.`, 400);
        }

        const password_hash = await hashPassword(newPassword);
        const data = { password_hash, is_temporary_password: false };

        await prisma.$transaction(async (tx) => {
            // la suppression consomme le jeton : deux requêtes simultanées ne peuvent pas l'utiliser toutes les deux
            const consumed = await tx.passwordResetToken.deleteMany({
                where: {
                    account_id: accountId,
                    account_type: accountType,
                    token_hash: hashToken(token),
                    expires_at: { gt: new Date() },
                },
            });
            if (consumed.count !== 1) throw new AppError(INVALID_LINK, 400);

            const updated = accountType === "admin"
                ? await tx.adminAccount.updateMany({ where: { id: accountId, status: "ACTIVE" }, data })
                : await tx.clientAccount.updateMany({ where: { id: accountId, status: "ACTIVE" }, data });
            if (updated.count !== 1) throw new AppError(INVALID_LINK, 400);

            await tx.refreshToken.updateMany({
                where: { account_id: accountId, account_type: accountType, revoked_at: null },
                data: { revoked_at: new Date() },
            });
        });
    }
}

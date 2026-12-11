import crypto from "crypto";
import { EventFactory, ROUTING_KEYS, SERVICES } from "@lupetopay/event-bus";
import { AppError } from "@app/shared";
import { eventBus } from "../config/config";
import { prisma } from "../lib/prisma.client";
import { hashToken } from "../lib/jsonwebtoken";

/**
 * Code à usage unique envoyé par e-mail pour confirmer une opération sensible.
 * Gardé en mémoire : un redémarrage du service invalide les codes en cours (10 min au plus),
 * l'utilisateur en redemande alors un.
 */
const TTL_MS = 10 * 60_000;
const RESEND_AFTER_MS = 60_000;
const MAX_ATTEMPTS = 5;

interface PendingCode {
    hash: string;
    expires_at: number;
    sent_at: number;
    attempts: number;
}

const pending = new Map<string, PendingCode>();
const keyOf = (accountId: string, purpose: string) => `${accountId}:${purpose}`;

const maskEmail = (email: string) => email.replace(/^(.{2})[^@]*/, "$1***");

export class ActionOtpService {

    /** `action` est la phrase affichée dans l'e-mail, ex. « supprimer l'application Boutique ». */
    static async send(accountId: string, purpose: string, action: string) {
        if (!accountId || !purpose || !action) throw new AppError("account_id, purpose et action requis", 400);

        const account = await prisma.clientAccount.findUnique({
            where: { id: accountId },
            select: { email: true, firstname: true, lastname: true },
        });
        if (!account) throw new AppError("Compte introuvable", 404);

        const key = keyOf(accountId, purpose);
        const previous = pending.get(key);
        if (previous && Date.now() - previous.sent_at < RESEND_AFTER_MS) {
            throw new AppError("Un code vient d'être envoyé. Patientez une minute avant d'en redemander un.", 429);
        }

        const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
        pending.set(key, { hash: hashToken(code), expires_at: Date.now() + TTL_MS, sent_at: Date.now(), attempts: 0 });

        try {
            await eventBus.publish(EventFactory.create(ROUTING_KEYS.NOTIFICATION.EMAIL, SERVICES.AUTH, {
                template: "otp-code",
                recipient: account.email,
                recipient_name: `${account.firstname} ${account.lastname}`,
                subject: "Votre code de vérification LupétoPay",
                code,
                action,
            }));
        } catch {
            pending.delete(key);
            throw new AppError("Impossible d'envoyer le code par e-mail, réessayez.", 503);
        }

        return { sent_to: maskEmail(account.email), expires_in_seconds: TTL_MS / 1000 };
    }

    static verify(accountId: string, purpose: string, code: string) {
        const key = keyOf(accountId, purpose);
        const entry = pending.get(key);
        if (!entry || entry.expires_at < Date.now()) {
            pending.delete(key);
            throw new AppError("Code expiré ou inexistant : demandez un nouveau code.", 400);
        }

        if (!code || hashToken(code) !== entry.hash) {
            entry.attempts += 1;
            if (entry.attempts >= MAX_ATTEMPTS) pending.delete(key);
            throw new AppError(
                entry.attempts >= MAX_ATTEMPTS ? "Trop d'essais : demandez un nouveau code." : "Code incorrect",
                400,
            );
        }

        pending.delete(key);
        return { verified: true };
    }
}

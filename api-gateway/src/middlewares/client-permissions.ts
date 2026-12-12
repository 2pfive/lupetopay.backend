import { Request, Response, NextFunction } from "express";
import { AppError } from "@app/shared";
import { requireAuth } from "./auth.middlewares";

export const FORBIDDEN_MESSAGE = "Vous n'êtes pas autorisé à effectuer cette opération";

type Rule = [methods: string, path: RegExp, permission: string];

const ID = "[^/]+";
const route = (path: string) => new RegExp(`^/api/v1${path}/?$`, "i");

/**
 * Actions des comptes marchands soumises à permission. La première règle qui correspond
 * s'applique ; une route absente (lecture) reste ouverte à tout utilisateur connecté.
 */
const RULES: Rule[] = [
    // applications marchandes
    ["POST", route(`/applications/create`), "app:create"],
    // annulation d'une création : l'app-merchant-service limite la purge à son auteur
    ["DELETE", route(`/applications/${ID}/purge`), "app:create"],
    ["DELETE", route(`/applications/${ID}`), "app:delete"],
    ["POST", route(`/applications/${ID}/deletion/(otp|confirm)`), "app:delete"],
    // la désactivation est définitive : même droit que la suppression
    ["PATCH", route(`/applications/${ID}/disable`), "app:delete"],
    ["PATCH", route(`/applications/${ID}/environment/(production|sandbox)`), "environment:production_access"],
    ["PATCH", route(`/applications/${ID}/(suspend|activate|webhook|callback)`), "app:update"],
    ["PATCH", route(`/applications/${ID}`), "app:update"],
    ["PUT", route(`/applications/${ID}/redirect-urls`), "app:update"],
    // le secret de signature des webhooks se lit et se renouvelle avec le droit de modifier l'application
    ["GET|POST", route(`/applications/${ID}/webhook-secret(/regenerate)?`), "app:update"],
    ["POST|PATCH|DELETE", route(`/applications/${ID}/whitelist(/${ID})?`), "app:update"],

    // clés API
    ["POST", route(`/auth/api-keys`), "api_key:create"],
    ["PATCH", route(`/auth/api-keys/${ID}/revoke`), "api_key:revoke"],
    ["DELETE", route(`/auth/api-keys(/app)?/${ID}`), "api_key:revoke"],

    // membres du workspace
    ["POST", route(`/auth/client/workspace/(invitation|member)`), "workspace_member:add"],
    ["DELETE", route(`/auth/client/workspace/${ID}/invitations/${ID}`), "workspace_member:add"],
    ["DELETE", route(`/auth/client/workspace/${ID}/member/${ID}`), "workspace_member:remove"],

    // dossier marchand / KYC
    ["POST|PUT|PATCH|DELETE", /^\/api\/v1\/partners(\/|$)/i, "merchant_profile:update"],
];

/** Échange key/secret du serveur marchand : volontairement sans session. */
const PUBLIC_API_KEY_ROUTES = route(`/auth/api-keys/(token|verify)`);

/** Un id de workspace dans le chemin : /…/workspace/<id>/… ou /…/workspaces/<id>/… */
const WORKSPACE_IN_PATH = /\/workspaces?\/([0-9a-f]{8}-[0-9a-f-]{27})(?:\/|$)/i;

function check(req: Request, _res: Response, next: NextFunction) {
    const user = req.user as any;
    // les administrateurs et les appels inter-services ont leurs propres contrôles
    if (user?.account_type !== "client") return next();

    const path = req.originalUrl.split("?")[0];

    // Les droits du jeton sont ceux du workspace actif : aucun accès aux autres workspaces
    // du compte sans l'avoir sélectionné. Un jeton antérieur à cette règle est renouvelé (401).
    const targeted = WORKSPACE_IN_PATH.exec(path)?.[1];
    if (targeted) {
        if (!("workspace_id" in user)) return next(new AppError("Session à renouveler", 401));
        if (user.workspace_id?.toLowerCase() !== targeted.toLowerCase()) {
            return next(new AppError("Cette ressource appartient à un autre de vos workspaces : sélectionnez-le d'abord", 403));
        }
    }
    const rule = RULES.find(([methods, pattern]) => methods.split("|").includes(req.method) && pattern.test(path));
    if (!rule) return next();

    const allowed = (user.permissions ?? []).some((p: any) => p.code === rule[2]);
    return next(allowed ? undefined : new AppError(FORBIDDEN_MESSAGE, 403));
}

export function enforceClientPermissions(req: Request, res: Response, next: NextFunction) {
    const path = req.originalUrl.split("?")[0];

    // la gestion des clés API exige une session (hors échange key/secret)
    if (/^\/api\/v1\/auth\/api-keys(\/|$)/i.test(path)) {
        if (PUBLIC_API_KEY_ROUTES.test(path) || req.method === "OPTIONS") return next();
        return requireAuth(req, res, () => check(req, res, next));
    }

    return check(req, res, next);
}

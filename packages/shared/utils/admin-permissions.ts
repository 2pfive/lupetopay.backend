import { AppError } from "../errorsHandlers/index";

interface AdminLike {
    account_type?: string;
    roles?: string[];
    permissions?: { code: string }[];
}

const SUPER_ADMIN_ROLE = "super_admin";

/** super_admin a tous les droits ; sinon la permission doit figurer dans le jeton. */
export function hasAdminPermission(user: AdminLike | undefined, code: string): boolean {
    if (!user || user.account_type !== "admin") return false;
    if (user.roles?.includes(SUPER_ADMIN_ROLE)) return true;
    return Boolean(user.permissions?.some((p) => p.code === code));
}

/** Lève une 403 si l'utilisateur n'est pas un administrateur disposant de cette permission. */
export function assertAdminPermission(user: AdminLike | undefined, code: string): void {
    if (!user || user.account_type !== "admin") throw new AppError("Accès réservé aux administrateurs", 403, "FORBIDDEN");
    if (!hasAdminPermission(user, code)) throw new AppError("Vous n'êtes pas autorisé à effectuer cette opération", 403, "FORBIDDEN");
}

/** Lit l'identité transmise par le gateway (x-user-data) sans dépendre de extractUser. */
export function adminFromHeader(header: unknown): AdminLike | undefined {
    try {
        return typeof header === "string" ? JSON.parse(header) : undefined;
    } catch {
        return undefined;
    }
}

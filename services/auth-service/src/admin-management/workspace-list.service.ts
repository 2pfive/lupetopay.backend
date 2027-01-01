import { AppError } from "@app/shared";
import { prisma } from "../lib/prisma.client";
import { AuthService } from "../auth.services";

const MAX_PAGE_SIZE = 100;
/** Plafond d'identifiants renvoyés aux autres services pour une recherche. */
const MAX_MATCHES = 5_000;

const accountSelect = { id: true, firstname: true, lastname: true, telephone: true, email: true, status: true } as const;

const words = (q: unknown) => (typeof q === "string" ? q.trim().slice(0, 100).split(/\s+/).filter(Boolean) : []);
const contains = (word: string) => ({ contains: word, mode: "insensitive" as const });
const accountMatch = (word: string) => [{ firstname: contains(word) }, { lastname: contains(word) }, { email: contains(word) }];

/** Workspaces de la plateforme pour la console : recherche, pagination et totaux calculés en base. */
export async function listWorkspaces(query: Record<string, unknown>) {
    const page = Math.max(1, Math.floor(Number(query.page)) || 1);
    const page_size = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(query.page_size)) || 20));
    const id = typeof query.id === "string" && query.id ? query.id : undefined;
    if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("id invalide", 400, "VALIDATION_ERROR");

    // chaque mot doit se trouver dans le nom, le code ou l'identité du propriétaire
    const where = {
        ...(id ? { id } : {}),
        AND: words(query.q).map((word) => ({
            OR: [{ name: contains(word) }, { code: contains(word) }, { owner: { OR: accountMatch(word) } }],
        })),
    };

    const [items, total, all, members, inactive, verified] = await Promise.all([
        prisma.workspace.findMany({
            where,
            orderBy: [{ name: "asc" }, { id: "asc" }],
            skip: (page - 1) * page_size,
            take: page_size,
            include: { owner: { select: accountSelect }, members: { select: { account: { select: accountSelect } } } },
        }),
        prisma.workspace.count({ where }),
        prisma.workspace.count(),
        prisma.workspaceMember.count(),
        prisma.workspace.count({ where: { status: { not: "ACTIVE" } } }),
        AuthService.verifiedWorkspaceIds(),
    ]);

    return {
        items: items.map((workspace) => ({ ...workspace, verified: verified.has(workspace.id) })),
        total,
        page,
        page_size,
        /** Toute la plateforme, sans tenir compte de la recherche. */
        stats: {
            workspaces: all,
            verified: verified.size ? await prisma.workspace.count({ where: { id: { in: [...verified] } } }) : 0,
            accounts: all + members,
            inactive,
        },
    };
}

/** Comptes et workspaces correspondant à une recherche faite par un autre service, qui ne connaît que leurs identifiants. */
export async function searchDirectory(q: unknown) {
    const terms = words(q);
    if (!terms.length) return { account_ids: [], workspace_ids: [] };
    const [accounts, workspaces] = await Promise.all([
        prisma.clientAccount.findMany({
            where: { AND: terms.map((word) => ({ OR: accountMatch(word) })) }, select: { id: true }, take: MAX_MATCHES,
        }),
        prisma.workspace.findMany({
            where: { AND: terms.map((word) => ({ OR: [{ name: contains(word) }, { code: contains(word) }] })) }, select: { id: true }, take: MAX_MATCHES,
        }),
    ]);
    return { account_ids: accounts.map((a) => a.id), workspace_ids: workspaces.map((w) => w.id) };
}

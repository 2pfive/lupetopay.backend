import { prisma } from "../lib/prisma.client";

/** Nombre maximal de workspaces possédés par un même compte. */
export const MAX_OWNED_WORKSPACES = 5;

export interface UserWorkspace {
    id: string;
    name: string;
    code: string;
    status: string;
    membership: "owner" | "member";
    /** Rôle dans ce workspace : super_admin pour le propriétaire. */
    role: string | null;
    owner_name: string;
}

/** Tous les workspaces d'un compte : ceux qu'il possède d'abord, puis ceux où il est membre. */
export async function listUserWorkspaces(accountId: string): Promise<UserWorkspace[]> {
    if (!accountId || !/^[0-9a-f-]{36}$/i.test(accountId)) return [];

    const select = { id: true, name: true, code: true, status: true, owner: { select: { firstname: true, lastname: true } } } as const;
    const [owned, memberships] = await Promise.all([
        prisma.workspace.findMany({ where: { owner_id: accountId }, select, orderBy: { name: "asc" } }),
        prisma.workspaceMember.findMany({
            where: { account_id: accountId },
            select: { role: { select: { name: true } }, workspace: { select } },
            orderBy: { joined_at: "asc" },
        }),
    ]);

    const toWorkspace = (w: (typeof owned)[number], membership: "owner" | "member", role: string | null): UserWorkspace => ({
        id: w.id, name: w.name, code: w.code, status: w.status, membership, role,
        owner_name: `${w.owner.firstname} ${w.owner.lastname}`.trim(),
    });

    const result = owned.map((w) => toWorkspace(w, "owner", "super_admin"));
    for (const m of memberships) {
        // le propriétaire figure parfois aussi dans les membres : il reste propriétaire
        if (!result.some((w) => w.id === m.workspace.id)) result.push(toWorkspace(m.workspace, "member", m.role?.name ?? null));
    }
    return result;
}

/** Workspace actif : le dernier utilisé s'il est encore accessible, sinon le premier de la liste. */
export async function currentWorkspaceOf(accountId: string): Promise<UserWorkspace | null> {
    const workspaces = await listUserWorkspaces(accountId);
    if (!workspaces.length) return null;
    const account = await prisma.clientAccount.findUnique({ where: { id: accountId }, select: { last_workspace_id: true } });
    return workspaces.find((w) => w.id === account?.last_workspace_id) ?? workspaces[0];
}

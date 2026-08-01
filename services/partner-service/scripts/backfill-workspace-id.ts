import axios from "axios";
import { prisma } from "../src/lib/prisma.client";
import { config } from "../src/lib/config";

// Backfill ponctuel : resout le workspace possede par chaque ProfilMerchant
// existant (via son client_api_id, aujourd'hui toujours un owner de workspace)
// et remplit la nouvelle colonne workspace_id. Idempotent : ne touche que les
// lignes ou workspace_id est encore NULL, donc rejouable sans risque.
async function main() {
    const pending = await prisma.profilMerchant.findMany({
        where: { workspace_id: null },
        select: { id: true, client_api_id: true },
    });

    console.log(`${pending.length} profil(s) marchand(s) à traiter.`);

    const internalUser = JSON.stringify({
        account_id: "internal-backfill-script",
        account_type: "service",
    });

    let updated = 0;
    let skipped = 0;

    for (const profil of pending) {
        try {
            const response = await axios.get(
                `${config.authServiceUrl}/client/workspace/owner/${profil.client_api_id}`,
                { headers: { "x-user-data": internalUser } }
            );

            const workspace = response.data?.data;

            if (!workspace?.id) {
                console.warn(`[SKIP] client_api_id=${profil.client_api_id} : réponse sans workspace exploitable.`);
                skipped++;
                continue;
            }

            await prisma.profilMerchant.update({
                where: { id: profil.id },
                data: { workspace_id: workspace.id },
            });

            console.log(`[OK] client_api_id=${profil.client_api_id} -> workspace_id=${workspace.id} (${workspace.name})`);
            updated++;
        } catch (error: any) {
            if (error.response?.status === 404) {
                console.warn(`[SKIP] client_api_id=${profil.client_api_id} : ce compte ne possède aucun workspace.`);
                skipped++;
            } else {
                console.error(`[ERROR] client_api_id=${profil.client_api_id} :`, error.message);
            }
        }
    }

    const errored = pending.length - updated - skipped;
    console.log(`Terminé : ${updated} mis à jour, ${skipped} ignoré(s), ${errored} en erreur.`);

    await prisma.$disconnect();
}

main().catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
});

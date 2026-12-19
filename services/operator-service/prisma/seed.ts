import { prisma } from "../src/lib/prisma.client";

/**
 * Opérateurs mobile money — seed idempotent (upsert par code).
 * Airtel est déclaré mais inactif tant que son connecteur n'existe pas.
 */
const OPERATORS = [
    {
        code: "MTN_CG",
        name: "MTN Mobile Money Congo",
        country_code: "CG",
        dial_code: "242",
        currency: "XAF",
        msisdn_prefixes: ["06"],
        is_active: true,
    },
    {
        code: "AIRTEL_CG",
        name: "Airtel Money Congo",
        country_code: "CG",
        dial_code: "242",
        currency: "XAF",
        msisdn_prefixes: ["05", "04"],
        is_active: false,
    },
];

async function main() {
    for (const operator of OPERATORS) {
        await prisma.operator.upsert({
            where: { code: operator.code },
            update: operator,
            create: operator,
        });
        console.log(`✅ ${operator.code} (${operator.is_active ? "actif" : "inactif"})`);
    }
}

main()
    .catch((error) => {
        console.error(error);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });

/**
 * Reprise des notifications du tableau de bord qui étaient stockées dans la base de l'auth-service.
 * Ne modifie QUE la base du notification-service (DATABASE_URL) ; la base d'auth n'est lue qu'en
 * lecture seule (AUTH_DATABASE_URL). Rejouable : les lignes déjà reprises sont ignorées.
 *
 *   AUTH_DATABASE_URL=postgresql://… node scripts/import-auth-notifications.mjs
 */
import "dotenv/config";
import pg from "pg";

const source = process.env.AUTH_DATABASE_URL;
const target = process.env.DATABASE_URL;
if (!source || !target) {
    console.error("AUTH_DATABASE_URL et DATABASE_URL sont requis.");
    process.exit(1);
}

const from = new pg.Client({ connectionString: source });
const to = new pg.Client({ connectionString: target });
await from.connect();
await to.connect();

try {
    await from.query("SET default_transaction_read_only = on");
    const { rows: notifications } = await from.query("SELECT * FROM workspace_notifications");
    const { rows: recipients } = await from.query("SELECT * FROM notification_recipients");
    const { rows: settings } = await from.query("SELECT * FROM notification_settings");

    await to.query("BEGIN");
    for (const n of notifications) {
        await to.query(
            `INSERT INTO workspace_notifications (id, workspace_id, category, title, message, link, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
            [n.id, n.workspace_id, n.category, n.title, n.message, n.link, n.created_at],
        );
    }
    for (const r of recipients) {
        await to.query(
            `INSERT INTO notification_recipients (notification_id, account_id, read_at)
             VALUES ($1,$2,$3) ON CONFLICT (notification_id, account_id) DO NOTHING`,
            [r.notification_id, r.account_id, r.read_at],
        );
    }
    for (const s of settings) {
        await to.query(
            `INSERT INTO notification_settings (workspace_id, category, shared)
             VALUES ($1,$2,$3) ON CONFLICT (workspace_id, category) DO NOTHING`,
            [s.workspace_id, s.category, s.shared],
        );
    }
    await to.query("COMMIT");
    console.log(`Repris : ${notifications.length} notifications, ${recipients.length} destinataires, ${settings.length} réglages.`);
} catch (error) {
    await to.query("ROLLBACK").catch(() => {});
    console.error("Échec de la reprise :", error.message);
    process.exitCode = 1;
} finally {
    await from.end();
    await to.end();
}

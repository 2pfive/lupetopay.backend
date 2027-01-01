import { Router } from "express";
import { MerchantApplicationControllers } from "./app.controller";
import internalRouter from "./internal.router";
import { guardApplication, requireLimitsReader, requireListScope, requireWorkspaceMember } from "./middlewares/workspace-member";

const router = Router();
const controller = new MerchantApplicationControllers();

router.use(internalRouter);

// toute route visant une application vérifie qu'elle appartient au workspace de l'appelant
router.param("id", guardApplication("id"));
router.param("code", guardApplication("code"));

// Journal d'audit de tout le workspace (réservé aux membres)
router.get("/workspaces/:workspace_id/audit-logs", requireWorkspaceMember, controller.getWorkspaceAuditLogs.bind(controller));

// Historique des envois de webhooks de toutes les applications du workspace
router.get("/workspaces/:workspace_id/webhook-deliveries", requireWorkspaceMember, controller.listWebhookDeliveries.bind(controller));

// Demandes de mise en production (validation réservée au propriétaire, vérifiée par le service)
router.get("/workspaces/:workspace_id/production-requests", requireWorkspaceMember, controller.listProductionRequests.bind(controller));
router.post("/production-requests/:requestId/:decision(approve|reject)", controller.decideProductionRequest.bind(controller));

// Limites accordées au workspace (applications en production, whitelist) et places occupées
router.get("/workspaces/:workspace_id/limits", requireLimitsReader, controller.getWorkspaceLimits.bind(controller));

// CRUD
router.post("/create", controller.createApplication.bind(controller));
router.get("/all", requireListScope, controller.listApplications.bind(controller));
router.get("/code/:code", controller.getApplicationByCode.bind(controller));
router.get("/:id", controller.getApplicationById.bind(controller));
router.patch("/:id", controller.updateApplication.bind(controller));
router.delete("/:id", controller.deleteApplication.bind(controller));
// Suppression par un marchand : motif + nom de l'application, puis code reçu par e-mail
router.post("/:id/deletion/otp", controller.requestDeletionCode.bind(controller));
router.post("/:id/deletion/confirm", controller.confirmDeletion.bind(controller));
// Suppression definitive (annulation de creation) : efface la ligne et ses dependances
router.delete("/:id/purge", controller.purgeApplication.bind(controller));

// Etat de l'application
router.patch("/:id/suspend", controller.suspendApplication.bind(controller));
router.patch("/:id/activate", controller.activateApplication.bind(controller));
router.patch("/:id/disable", controller.disableApplication.bind(controller));

// Environnement
router.patch("/:id/environment/sandbox", controller.switchToSandbox.bind(controller));
router.patch("/:id/environment/production", controller.switchToProduction.bind(controller));
router.get("/:id/configuration-status", controller.getConfigurationStatus.bind(controller));

// Secret de signature des webhooks (lu aussi par le payment-service avec le secret interne)
router.get("/:id/webhook-secret", controller.getWebhookSecret.bind(controller));
router.post("/:id/webhook-secret/regenerate", controller.regenerateWebhookSecret.bind(controller));

// Callbacks
router.patch("/:id/webhook", controller.updateWebhook.bind(controller));
router.patch("/:id/callback", controller.updateCallback.bind(controller));
router.put("/:id/redirect-urls", controller.updateRedirectUrls.bind(controller));

// IP Whitelist
router.post("/:id/whitelist", controller.addWhitelistIP.bind(controller));
router.get("/:id/whitelist", controller.listWhitelistIPs.bind(controller));
router.patch("/:id/whitelist/:whitelistId", controller.updateWhitelistIP.bind(controller));
router.delete("/:id/whitelist/:whitelistId", controller.removeWhitelistIP.bind(controller));

// Audit
router.get("/:id/audit-logs", controller.getAuditLogs.bind(controller));

export default router;

import { Router } from "express";
import { MerchantApplicationControllers } from "./app.controller";
import { requireWorkspaceMember } from "./middlewares/workspace-member";

const router = Router();
const controller = new MerchantApplicationControllers();

// Journal d'audit de tout le workspace (réservé aux membres)
router.get("/workspaces/:workspace_id/audit-logs", requireWorkspaceMember, controller.getWorkspaceAuditLogs.bind(controller));

// CRUD
router.post("/create", controller.createApplication.bind(controller));
router.get("/all", controller.listApplications.bind(controller));
router.get("/code/:code", controller.getApplicationByCode.bind(controller));
router.get("/:id", controller.getApplicationById.bind(controller));
router.patch("/:id", controller.updateApplication.bind(controller));
router.delete("/:id", controller.deleteApplication.bind(controller));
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

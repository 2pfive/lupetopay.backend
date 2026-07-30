import { Router } from "express";
import { MerchantApplicationControllers } from "./app.controller";

const router = Router();
const controller = new MerchantApplicationControllers();

// CRUD
router.post("/applications", controller.createApplication.bind(controller));
router.get("/applications", controller.listApplications.bind(controller));
router.get("/applications/code/:code", controller.getApplicationByCode.bind(controller));
router.get("/applications/:id", controller.getApplicationById.bind(controller));
router.patch("/applications/:id", controller.updateApplication.bind(controller));
router.delete("/applications/:id", controller.deleteApplication.bind(controller));

// Etat de l'application
router.patch("/applications/:id/suspend", controller.suspendApplication.bind(controller));
router.patch("/applications/:id/activate", controller.activateApplication.bind(controller));
router.patch("/applications/:id/disable", controller.disableApplication.bind(controller));

// Environnement
router.patch("/applications/:id/environment/sandbox", controller.switchToSandbox.bind(controller));
router.patch("/applications/:id/environment/production", controller.switchToProduction.bind(controller));
router.get("/applications/:id/configuration-status", controller.getConfigurationStatus.bind(controller));

// Callbacks
router.patch("/applications/:id/webhook", controller.updateWebhook.bind(controller));
router.patch("/applications/:id/callback", controller.updateCallback.bind(controller));
router.put("/applications/:id/redirect-urls", controller.updateRedirectUrls.bind(controller));

// IP Whitelist
router.post("/applications/:id/whitelist", controller.addWhitelistIP.bind(controller));
router.get("/applications/:id/whitelist", controller.listWhitelistIPs.bind(controller));
router.patch("/applications/:id/whitelist/:whitelistId", controller.updateWhitelistIP.bind(controller));
router.delete("/applications/:id/whitelist/:whitelistId", controller.removeWhitelistIP.bind(controller));

// Audit
router.get("/applications/:id/audit-logs", controller.getAuditLogs.bind(controller));

export default router;

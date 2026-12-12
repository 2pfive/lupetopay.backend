import { Router, type NextFunction, type Request, type Response } from "express";
import { AppError, adminFromHeader, assertAdminPermission, createApiResponse } from "@app/shared";
import { requireMerchant } from "./middlewares/merchant-auth";
import { PaymentService } from "./payments/payment.service";
import { paymentMessage } from "./payments/failure-messages";
import { asyncHandler } from "./lib/async-handler";
import { requireWorkspaceMember } from "./middlewares/dashboard-auth";
import { PaymentDashboardService } from "./payments/payment-dashboard.service";
import { requireAdmin } from "./middlewares/admin-auth";
import { PaymentAdminService } from "./payments/payment-admin.service";
import { OperatorClient, OperatorClientError } from "./clients/operator.client";

const router = Router();

/**
 * API marchand (exposée via le gateway sous /api/v1/payment).
 * Authentification : Authorization: Bearer <token de clé API>.
 */
router.use("/collections", requireMerchant);

// 201 : paiement créé et envoyé à l'opérateur (statut PROCESSING en général)
// 200 : rejeu idempotent d'une merchant_reference déjà utilisée
router.post("/collections", asyncHandler(async (req, res) => {
    const { payment, created } = await PaymentService.create(req.merchant!, req.body);
    const view = PaymentService.toView(payment);
    res.status(created ? 201 : 200).json(createApiResponse(
        true,
        view,
        paymentMessage(
            view.status,
            view.failure,
            created ? "Paiement initié : en attente de validation par le payeur" : "Paiement déjà existant pour cette référence",
        ),
    ));
}));

router.get("/collections", asyncHandler(async (req, res) => {
    const result = await PaymentService.listForMerchant(req.merchant!, req.query as Record<string, unknown>);
    res.json(createApiResponse(true, result, "Paiements récupérés"));
}));

router.get("/collections/:id", asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError("Identifiant de paiement invalide", 400, "VALIDATION_ERROR");

    const payment = await PaymentService.getForMerchant(req.merchant!, id);
    const view = PaymentService.toView(payment);
    res.json(createApiResponse(true, view, paymentMessage(view.status, view.failure, "Paiement récupéré")));
}));

/**
 * Dashboard (exposé via le gateway sous /api/v1/payment/dashboard, protégé par
 * la session utilisateur : requireAuth au niveau du gateway).
 */
router.use("/dashboard/workspaces/:workspace_id", requireWorkspaceMember);

/**
 * Console d'administration (exposé via le gateway sous /api/v1/payment/admin,
 * protégé par requireAuth + requireAdmin au niveau du gateway).
 */
router.use("/admin", requireAdmin);

// ----- opérateurs (relais vers l'operator-service ; modification réservée aux super administrateurs) -----

function relayOperatorError(error: unknown): never {
    if (error instanceof OperatorClientError) {
        throw new AppError(error.message, error.http_status && error.http_status < 500 ? error.http_status : 503, error.code ?? "OPERATOR_SERVICE_ERROR");
    }
    throw error;
}

/** Permission de la console exigée pour une route d'administration. */
const requirePermission = (code: string) => (req: Request, _res: Response, next: NextFunction) => {
    try {
        assertAdminPermission(adminFromHeader(req.headers["x-user-data"]), code);
        next();
    } catch (error) {
        next(error);
    }
};

router.get("/admin/operators", requirePermission("operator:read"), asyncHandler(async (_req, res) => {
    const operators = await OperatorClient.listForAdmin().catch(relayOperatorError);
    res.json(createApiResponse(true, operators, "Opérateurs"));
}));

router.patch("/admin/operators/:code", requirePermission("operator:update"), asyncHandler(async (req, res) => {
    const { name, msisdn_prefixes, is_active } = req.body ?? {};
    const operator = await OperatorClient.updateOperator(String(req.params.code), { name, msisdn_prefixes, is_active }).catch(relayOperatorError);
    res.json(createApiResponse(true, operator, "Opérateur mis à jour"));
}));

router.get("/admin/overview", requirePermission("dashboard:read"), asyncHandler(async (req, res) => {
    const overview = await PaymentAdminService.overview(req.query as Record<string, unknown>);
    res.json(createApiResponse(true, overview, "Vue d'ensemble des paiements"));
}));

router.get("/admin/payments", requirePermission("transaction:read"), asyncHandler(async (req, res) => {
    const result = await PaymentAdminService.list(req.query as Record<string, unknown>);
    res.json(createApiResponse(true, result, "Transactions récupérées"));
}));

router.get("/admin/payments/:id", requirePermission("transaction:read"), asyncHandler(async (req, res) => {
    const payment = await PaymentAdminService.get(String(req.params.id));
    res.json(createApiResponse(true, payment, "Transaction récupérée"));
}));

router.get("/dashboard/workspaces/:workspace_id/payments", asyncHandler(async (req, res) => {
    const result = await PaymentDashboardService.list(String(req.params.workspace_id), req.query as Record<string, unknown>);
    res.json(createApiResponse(true, result, "Paiements du workspace récupérés"));
}));

router.get("/dashboard/workspaces/:workspace_id/applications/:application_id/stats", asyncHandler(async (req, res) => {
    const stats = await PaymentDashboardService.applicationStats(String(req.params.workspace_id), String(req.params.application_id), req.query.days);
    res.json(createApiResponse(true, stats, "Indicateurs de l'application"));
}));

router.get("/dashboard/workspaces/:workspace_id/events", asyncHandler(async (req, res) => {
    const result = await PaymentDashboardService.events(String(req.params.workspace_id), req.query as Record<string, unknown>);
    res.json(createApiResponse(true, result, "Événements de paiement récupérés"));
}));

router.get("/dashboard/workspaces/:workspace_id/payments/:id", asyncHandler(async (req, res) => {
    const payment = await PaymentDashboardService.get(String(req.params.workspace_id), String(req.params.id));
    res.json(createApiResponse(true, payment, "Paiement récupéré"));
}));

export default router;

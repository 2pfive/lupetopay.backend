import { Router, type Request, type Response } from "express";
import { AppError, createApiResponse, logger } from "@app/shared";
import { CollectionService } from "./collections/collection.service";
import { OperatorService } from "./operators/operator.service";
import { getCollectionProvider } from "./providers/registry";
import { normalizeMsisdn } from "./lib/msisdn";
import { requireInternalService } from "./middlewares";
import { asyncHandler } from "./lib/async-handler";
import type { Environment } from "./config/config";

const router = Router();

function parseEnvironment(value: unknown): Environment {
    if (value === "SANDBOX" || value === "PRODUCTION") return value;
    throw new AppError("environment requis (SANDBOX | PRODUCTION)", 400);
}

// =====================================================
// CALLBACKS OPERATEURS (publics, non authentifiés)
// =====================================================

// MoMo envoie un PUT sur l'X-Callback-Url. On répond tout de suite :
// le traitement relit le statut chez l'opérateur et ne fait pas confiance au corps.
router.put("/callbacks/:operator/collections", (req: Request, res: Response) => {
    const operatorCode = String(req.params.operator).toUpperCase();
    res.status(200).end();

    CollectionService.handleCallback(operatorCode, req.body ?? {}).catch((error) => {
        logger.error(`Traitement du callback ${operatorCode} impossible`, error);
    });
});

// =====================================================
// ROUTES INTERNES (x-service-secret)
// =====================================================

router.use(requireInternalService);

router.get("/operators", asyncHandler(async (_req, res) => {
    res.json(createApiResponse(true, await OperatorService.list(), "Opérateurs"));
}));

router.get("/operators/admin", asyncHandler(async (_req, res) => {
    res.json(createApiResponse(true, await OperatorService.adminList(), "Opérateurs (administration)"));
}));

router.patch("/operators/:code", asyncHandler(async (req, res) => {
    const operator = await OperatorService.update(String(req.params.code).toUpperCase(), req.body ?? {});
    res.json(createApiResponse(true, operator, "Opérateur mis à jour"));
}));

router.post("/collections", asyncHandler(async (req, res) => {
    const { payment_id, amount, currency, msisdn, environment, operator_code, payer_message, payee_note } = req.body ?? {};
    const collection = await CollectionService.initiate({
        payment_id,
        amount: String(amount ?? ""),
        currency,
        msisdn,
        environment: parseEnvironment(environment),
        operator_code,
        payer_message,
        payee_note,
    });
    res.status(202).json(createApiResponse(true, collection, "Demande de paiement envoyée à l'opérateur"));
}));

// ?refresh=true : interroge l'opérateur si la collecte est encore en attente.
router.get("/collections/payment/:payment_id", asyncHandler(async (req, res) => {
    const collection = await CollectionService.getByPaymentId(String(req.params.payment_id), req.query.refresh === "true");
    res.json(createApiResponse(true, collection, "Collecte récupérée"));
}));

router.get("/operators/:code/account-holders/:msisdn/active", asyncHandler(async (req, res) => {
    const environment = parseEnvironment(req.query.environment);
    const msisdn = normalizeMsisdn(String(req.params.msisdn), "242");
    if (!msisdn) throw new AppError("Numéro invalide", 400, "INVALID_MSISDN");

    const active = await getCollectionProvider(String(req.params.code)).isAccountHolderActive(environment, msisdn);
    res.json(createApiResponse(true, { msisdn, active }, "Statut du compte récupéré"));
}));

router.get("/operators/:code/balance", asyncHandler(async (req, res) => {
    const environment = parseEnvironment(req.query.environment);
    const balance = await getCollectionProvider(String(req.params.code)).getBalance(environment);
    res.json(createApiResponse(true, balance, "Solde récupéré"));
}));

export default router;

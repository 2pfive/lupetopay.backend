import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { AppError, createApiResponse, handleApiResponseError } from "@app/shared";
import { KycPolicyService } from "../services/kyc-policy.service";

/**
 * Configuration KYC depuis la console (gateway : /api/v1/partners/admin, requireAuth + requireAdmin).
 * Lecture : tout administrateur. Modification : super administrateurs uniquement.
 */
const router = Router();

function handle(fn: (req: Request, res: Response) => Promise<unknown>, write = false): RequestHandler {
    return (req: Request, res: Response, _next: NextFunction) => {
        const user = req.user as { account_type?: string; roles?: string[] } | undefined;
        if (user?.account_type !== "admin") return handleApiResponseError(new AppError("Accès réservé aux administrateurs", 403), res);
        if (write && !(user.roles ?? []).includes("super_admin")) {
            return handleApiResponseError(new AppError("Réservé aux super administrateurs", 403), res);
        }
        fn(req, res).catch((error) => handleApiResponseError(error, res));
    };
}

router.get("/admin/kyc-policies", handle(async (_req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.list(), "Profils KYC"));
}));

router.post("/admin/kyc-policies", handle(async (req, res) => {
    res.status(201).json(createApiResponse(true, await KycPolicyService.createPolicy(req.body ?? {}), "Profil KYC créé"));
}, true));

router.patch("/admin/kyc-policies/:id", handle(async (req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.updatePolicy(String(req.params.id), req.body ?? {}), "Profil KYC mis à jour"));
}, true));

router.post("/admin/kyc-policies/:id/requirements", handle(async (req, res) => {
    res.status(201).json(createApiResponse(true, await KycPolicyService.addRequirement(String(req.params.id), req.body ?? {}), "Pièce ajoutée"));
}, true));

router.patch("/admin/kyc-requirements/:id", handle(async (req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.updateRequirement(String(req.params.id), req.body ?? {}), "Pièce mise à jour"));
}, true));

router.delete("/admin/kyc-requirements/:id", handle(async (req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.deleteRequirement(String(req.params.id)), "Pièce supprimée"));
}, true));

export default router;

import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { assertAdminPermission, createApiResponse, handleApiResponseError } from "@app/shared";
import { KycPolicyService } from "../services/kyc-policy.service";

/**
 * Configuration KYC depuis la console (gateway : /api/v1/partners/admin, requireAuth + requireAdmin).
 * Lecture : kyc_policy:read. Modification : kyc_policy:update (super_admin les a toutes).
 */
const router = Router();

function handle(fn: (req: Request, res: Response) => Promise<unknown>, permission = "kyc_policy:read"): RequestHandler {
    return (req: Request, res: Response, _next: NextFunction) => {
        try {
            assertAdminPermission(req.user, permission);
        } catch (error) {
            return handleApiResponseError(error, res);
        }
        fn(req, res).catch((error) => handleApiResponseError(error, res));
    };
}

router.get("/admin/kyc-policies", handle(async (_req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.list(), "Profils KYC"));
}));

router.post("/admin/kyc-policies", handle(async (req, res) => {
    res.status(201).json(createApiResponse(true, await KycPolicyService.createPolicy(req.body ?? {}), "Profil KYC créé"));
}, "kyc_policy:update"));

router.patch("/admin/kyc-policies/:id", handle(async (req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.updatePolicy(String(req.params.id), req.body ?? {}), "Profil KYC mis à jour"));
}, "kyc_policy:update"));

router.post("/admin/kyc-policies/:id/requirements", handle(async (req, res) => {
    res.status(201).json(createApiResponse(true, await KycPolicyService.addRequirement(String(req.params.id), req.body ?? {}), "Pièce ajoutée"));
}, "kyc_policy:update"));

router.patch("/admin/kyc-requirements/:id", handle(async (req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.updateRequirement(String(req.params.id), req.body ?? {}), "Pièce mise à jour"));
}, "kyc_policy:update"));

router.delete("/admin/kyc-requirements/:id", handle(async (req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.deleteRequirement(String(req.params.id)), "Pièce supprimée"));
}, "kyc_policy:update"));

router.delete("/admin/kyc-policies/:id", handle(async (req, res) => {
    res.json(createApiResponse(true, await KycPolicyService.deletePolicy(String(req.params.id)), "Profil supprimé"));
}, "kyc_policy:update"));

export default router;

import { Router } from "express";
import { upload } from "../config/multer";
import { PartnerController } from "../controllers/partner.controllers";
import { PartnerService } from "../services/partner.service";
import { config } from "../lib/config";

const controller=new PartnerController()
const router = Router();

router.post('/',controller.createPartner) // créer une demande marchande 
router.post('/admin/review/:demande_id',controller.reviewMerchantRequest) //
router.post('/admin/finalize/:demande_id',controller.finalizeMerchantRequest) // décider du statut final d'une demande marchande, active la mise en production
router.patch('/admin/demandes/:demande_id/limits',controller.updateDemandeLimits) // ajuster les limites d'un marchand validé
router.post('/admin/kyc/:kyc_id/requirements/:requirement_id/review',controller.reviewRequirementSubmission) // review d'un requirement kyc
router.post('/admin/kyc/:kyc_id/close',controller.closeKycProfile) // cloturer un profil KYC || rejected
router.get('/admin/kyc',controller.listKycDossiers) // file de revue des dossiers KYC (console d'administration)

// interne (auth-service) : workspaces dont la mise en production est validée ; protégé par le secret partagé
router.get('/internal/verified-workspaces', async (req, res) => {
    if (!config.internalServiceSecret || req.headers["x-service-secret"] !== config.internalServiceSecret) {
        return res.status(403).json({ success: false, message: "Accès refusé" })
    }
    try {
        res.json({ success: true, data: await PartnerService.listVerifiedWorkspaceIds() })
    } catch {
        res.status(500).json({ success: false, message: "Erreur interne" })
    }
})

router.get('/:account_id/verify/status',controller.verifyEligibility) // vérifier qu'un partenaire puisse aller en production
router.get('/workspace/:workspace_id/verify/status',controller.verifyEligibilityByWorkspace) // idem, mais côté app-merchant-service (clé = workspace)
router.get('/:client_api_id/onboarding',controller.getMerchantRequestOnboarding) // suivre le profil kyc 
router.get('/admin/:client_api_id/kyc/attempts',controller.getKycAttempts) // voir le nombre de tentatives de soumission
router.post('/:account_id/kyc',upload.any(),controller.submitKYC) // soumettre les requirements KCY
export default router;
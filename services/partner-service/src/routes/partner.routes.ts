import { Router } from "express";
import { upload } from "../config/multer";
import { PartnerController } from "../controllers/partner.controllers";

const controller=new PartnerController()
const router = Router();

router.post('/',controller.createPartner) // créer une demande marchande 
router.post('/admin/review/:demande_id',controller.reviewMerchantRequest) //
router.post('/admin/finalize/:demande_id',controller.finalizeMerchantRequest) // décider du statut final d'une demande marchande, active la mise en production
router.post('/admin/kyc/:kyc_id/requirements/:requirement_id/review',controller.reviewRequirementSubmission) // review d'un requirement kyc
router.post('/admin/kyc/:kyc_id/close',controller.closeKycProfile) // cloturer un profil KYC || rejected
router.get('/admin/kyc',controller.listKycDossiers) // file de revue des dossiers KYC (console d'administration)

router.get('/:account_id/verify/status',controller.verifyEligibility) // vérifier qu'un partenaire puisse aller en production
router.get('/workspace/:workspace_id/verify/status',controller.verifyEligibilityByWorkspace) // idem, mais côté app-merchant-service (clé = workspace)
router.get('/:client_api_id/onboarding',controller.getMerchantRequestOnboarding) // suivre le profil kyc 
router.get('/admin/:client_api_id/kyc/attempts',controller.getKycAttempts) // voir le nombre de tentatives de soumission
router.post('/:account_id/kyc',upload.any(),controller.submitKYC) // soumettre les requirements KCY
export default router;
import { Router } from "express";
import { upload } from "../config/multer";
import { PartnerController } from "../controllers/partner.controllers";

const controller=new PartnerController()
const router = Router();
router.post('/',controller.createPartner)
router.post('/admin/review/:demande_id',controller.reviewMerchantRequest)
router.get('/:client_api_id/onboarding',controller.getMerchantRequestOnboarding)
router.post('/:account_id/kyc',upload.any(),controller.submitKYC)
export default router;
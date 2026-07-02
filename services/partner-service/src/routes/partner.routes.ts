import { Router } from "express";
import { upload } from "../config/multer";
import {
    createPartnerController,
    getPartnerByIdController,
    checkPartnerExistsController,
    getAllPartnersController,
    updatePartnerStatusController,
    updateDemandeStatutController,
    getAllDemandesController,
    createKYCProfileController,
    getKYCProfileController,
    uploadDocumentController
} from "../controllers/partner.controllers";

const router = Router();

router.post("/", createPartnerController);

router.get("/demandes", getAllDemandesController);

router.post("/kyc", createKYCProfileController);

router.get("/kyc/:merchantId", getKYCProfileController);

router.get("/:id", getPartnerByIdController);

router.get("/:id/exists", checkPartnerExistsController);

router.get("/", getAllPartnersController);

router.patch("/:id/status", updatePartnerStatusController);

router.patch("/demandes/:id/status", updateDemandeStatutController);

router.post("/kyc/documents", upload.single("document"), uploadDocumentController);

export default router;
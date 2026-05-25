import { Router } from "express";

import {
    createPartnerController,
    getPartnerByIdController,
    checkPartnerExistsController,
    getAllPartnersController, 
    updatePartnerStatusController
} from "../controllers/partner.controllers";

const router = Router();

router.post("/", createPartnerController);

router.get("/:id", getPartnerByIdController);

router.get("/:id/exists", checkPartnerExistsController);

router.get( "/", getAllPartnersController);

router.patch("/:id/status", updatePartnerStatusController);

export default router;
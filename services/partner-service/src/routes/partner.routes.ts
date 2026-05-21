import { Router } from "express";

import {
    createPartnerController,
    getPartnerByIdController,
    checkPartnerExistsController
} from "../controllers/partner.controllers";

const router = Router();

router.post("/", createPartnerController);

router.get("/:id", getPartnerByIdController);

router.get("/:id/exists", checkPartnerExistsController);

export default router;
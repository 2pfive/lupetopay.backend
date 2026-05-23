import { Router } from "express";
import { AuthControllers } from "./auth.controller";

const router = Router();

// =========================
// ADMIN ROUTES
// =========================

router.post(
    "/admin/register",
    AuthControllers.createAdminController
);

router.post(
    "/admin/login",
    AuthControllers.loginController
);

// =========================
// TEMPORARY DISABLED ROUTES
// =========================

// Décommente uniquement lorsque
// les méthodes existent réellement
// dans auth.controller.ts

/*
router.post(
    "/admin/refresh",
    AuthControllers.refreshTokenController
);

router.post(
    "/admin/refresh-access",
    AuthControllers.refreshAccessTokenController
);

router.patch(
    "/admin/status",
    AuthControllers.updateAdminStatusController
);

router.post(
    "/client/register",
    AuthControllers.createClientController
);

router.post(
    "/client/login",
    AuthControllers.loginClientController
);

router.patch(
    "/client/status",
    AuthControllers.updateClientStatusController
);

router.patch(
    "/change-password",
    AuthControllers.changePasswordController
);

router.post(
    "/reset-password",
    AuthControllers.resetPasswordController
);

router.patch(
    "/force-change-password",
    AuthControllers.forceChangeTemporaryPasswordController
);
*/

export default router;
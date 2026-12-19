import { Router } from "express";
import { NotificationController } from "../controllers/notification.controller";

const router = Router();
const controller = new NotificationController();

router.post("/", controller.create);
router.get("/pending", controller.getPending);
router.get("/:id", controller.getById);
router.patch("/:id/status", controller.updateStatus);
router.delete("/:id", controller.delete);

export default router;
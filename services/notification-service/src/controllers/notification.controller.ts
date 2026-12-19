import { Request, Response, NextFunction } from "express";

import { NotificationService } from "../services/notification.service";

interface NotificationParams {
    id: string;
}

export class NotificationController {
    private readonly notificationService = new NotificationService();

    create = async (
        req: Request,
        res: Response,
        next: NextFunction,
    ): Promise<void> => {
        try {
            const notification = await this.notificationService.create(req.body);

            res.status(201).json({
                success: true,
                data: notification,
            });
        } catch (error) {
            next(error);
        }
    };

    getById = async (
        req: Request<NotificationParams>,
        res: Response,
        next: NextFunction,
    ): Promise<void> => {
        try {
            const { id } = req.params;

            const notification = await this.notificationService.getById(id);

            if (!notification) {
                res.status(404).json({
                    success: false,
                    message: "Notification introuvable.",
                });
                return;
            }

            res.status(200).json({
                success: true,
                data: notification,
            });
        } catch (error) {
            next(error);
        }
    };

    getPending = async (
        _req: Request,
        res: Response,
        next: NextFunction,
    ): Promise<void> => {
        try {
            const notifications =
                await this.notificationService.getPending();

            res.status(200).json({
                success: true,
                data: notifications,
            });
        } catch (error) {
            next(error);
        }
    };

    updateStatus = async (
        req: Request<NotificationParams>,
        res: Response,
        next: NextFunction,
    ): Promise<void> => {
        try {
            const { id } = req.params;

            const notification =
                await this.notificationService.updateStatus(
                    id,
                    req.body,
                );

            res.status(200).json({
                success: true,
                data: notification,
            });
        } catch (error) {
            next(error);
        }
    };

    delete = async (
        req: Request<NotificationParams>,
        res: Response,
        next: NextFunction,
    ): Promise<void> => {
        try {
            const { id } = req.params;

            await this.notificationService.delete(id);

            res.status(200).json({
                success: true,
                message: "Notification supprimée avec succès.",
            });
        } catch (error) {
            next(error);
        }
    };
}
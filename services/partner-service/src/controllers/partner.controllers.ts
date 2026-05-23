import { Request, Response } from "express";
import { PartnerService } from "../services/partner.service";
import { createApiResponse } from "../utils/apiResponse";

export const createPartnerController = async (
    req: Request,
    res: Response
) => {

    try {

        const partner = await PartnerService.createPartner(req.body);

        return res.status(201).json(
            createApiResponse({
                success: true,
                message: "Partner created successfully",
                data: partner
            })
        );

    } catch (error) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: "Internal server error"
            })
        );
    }
};

export const getPartnerByIdController = async (
    req: Request,
    res: Response
) => {

    try {

        const partner = await PartnerService.getPartnerById(
            req.params.id as string
        );

        if (!partner) {

            return res.status(404).json(
                createApiResponse({
                    success: false,
                    message: "Partner not found"
                })
            );
        }

        return res.status(200).json(
            createApiResponse({
                success: true,
                message: "Partner found",
                data: partner
            })
        );

    } catch (error) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: "Internal server error"
            })
        );
    }
};

export const checkPartnerExistsController = async (
    req: Request,
    res: Response
) => {

    try {

        const exists = await PartnerService.partnerExists(
            req.params.id as string
        );

        return res.status(200).json(
            createApiResponse({
                success: true,
                message: "Partner existence checked",
                data: {
                    exists
                }
            })
        );

    } catch (error) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: "Internal server error"
            })
        );
    }

};
export const getAllPartnersController = async (
    _req: Request,
    res: Response
) => {

    try {

        const partners = await PartnerService.getAllPartners();

        return res.status(200).json(
            createApiResponse({
                success: true,
                message: "Partners retrieved successfully",
                data: partners
            })
        );

    } catch (error) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: "Internal server error"
            })
        );
    }
};
export const updatePartnerStatusController = async (
    req: Request,
    res: Response
) => {

    try {

        const { statutCompte } = req.body;

        const partner = await PartnerService.updatePartnerStatus(
            req.params.id as string,
            statutCompte
        );

        return res.status(200).json(
            createApiResponse({
                success: true,
                message: "Partner status updated successfully",
                data: partner
            })
        );

    } catch (error) {

        console.error(error);

        return res.status(500).json(
            createApiResponse({
                success: false,
                message: "Internal server error"
            })
        );
    }
};
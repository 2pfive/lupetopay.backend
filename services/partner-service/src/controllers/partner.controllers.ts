import { Request, Response } from "express";
import { PartnerService } from "../services/partner.service";
import { createApiResponse } from "../utils/apiResponse";
import { CreateProfilMerchantDTO } from "../dto/create-profil-merchant.dto";
import { CreateKYCProfileDTO } from "../dto/create-kyc-profile.dto";
import { UploadDocumentDTO } from "../dto/upload-document.dto";

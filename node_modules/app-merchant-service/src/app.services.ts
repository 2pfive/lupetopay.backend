import { validateCreateMerchantApp } from "./lib/helper";
import { prisma } from "./lib/prisma.client";
import { CreateMerchantAppDTO } from "./types";

export class MerchantAppService{

    static async createMerchanApp(application:CreateMerchantAppDTO){
        validateCreateMerchantApp(application)
        
    }
}
import "express";

declare global {

    namespace Express {

        interface Request {

            user?: any;

            refreshToken?: string;

        }

    }

}
declare namespace Express {

    interface Request {
        user?: any;
    }
}
import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Transmet au middleware d'erreur les rejets des handlers asynchrones.
 * Indispensable avec Express 4 (version réellement résolue dans le monorepo) :
 * sans cela, une erreur levée dans un handler async fait planter le processus.
 */
export function asyncHandler(handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
    return (req, res, next) => {
        handler(req, res, next).catch(next);
    };
}

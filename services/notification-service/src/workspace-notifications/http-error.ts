/** Erreur dont le statut HTTP est repris par le middleware d'erreurs. */
export class HttpError extends Error {
    constructor(message: string, readonly status: number) {
        super(message);
    }
}

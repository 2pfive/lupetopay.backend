export class AppError extends Error {

    statusCode: number;
    errorCode: string;
    isOperational: boolean;

    constructor(message: string, statusCode: number, errorCode: string = "ERROR") {
        super(message);

        this.statusCode = statusCode; // statut http ex: 200, 401...
        this.isOperational = true;
        this.errorCode = errorCode

        Error.captureStackTrace(this, this.constructor);
    }
}


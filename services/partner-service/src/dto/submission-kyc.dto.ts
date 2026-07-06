export interface KycSubmissionDto {
    requirement_id: string;
    text?: string;
    json?: Record<string, any>;

    documents?: {
        originalname: string;
        filename: string;
        path: string;
        mimetype: string;
        size: number;
    }[];
}

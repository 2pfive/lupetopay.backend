export const createApiResponse = ({
    success,
    message,
    data = null
}: {
    success: boolean;
    message: string;
    data?: any;
}) => {
    return {
        success,
        data,
        message
    };
};
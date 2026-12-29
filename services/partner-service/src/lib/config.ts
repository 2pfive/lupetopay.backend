

export const config = {
    authServiceUrl: process.env.AUTH_SERVICE_URL,
    notificationServiceUrl: process.env.NOTIFICATION_SERVICE_URL || "http://localhost:3303",
    internalServiceSecret: process.env.INTERNAL_SERVICE_SECRET,
}
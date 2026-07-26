export const ROUTING_KEYS = {

    AUTH: {
        USER_CREATED: "auth.user.created",
        USER_UPDATED: "auth.user.updated",
    },

    PARTNER: {
        CREATED: "partner.created",
        UPDATED: "partner.updated",
        DELETED: "partner.deleted",
    },

    OPERATOR: {
        CREATED: "operator.created",
        UPDATED: "operator.updated",
        DELETED: "operator.deleted",
    },

    PAYMENT: {
        CREATED: "payment.created",
        COMPLETED: "payment.completed",
        FAILED: "payment.failed",
    },

    WALLET: {
        CREATED: "wallet.created",
        CREDITED: "wallet.credited",
        DEBITED: "wallet.debited",
    },

    TRANSACTION: {
        CREATED: "transaction.created",
        FAILED: "transaction.failed",
    },

    NOTIFICATION: {
        EMAIL: "notification.email",
        SMS: "notification.sms",
        PUSH: "notification.push",
    },

} as const;
export const ROUTING_KEYS = {

    AUTH: {
        USER_CREATED: "auth.user.created",
        USER_UPDATED: "auth.user.updated",

        DLQ: "auth.dlq",
    },

    PARTNER: {
        CREATED: "partner.created",
        UPDATED: "partner.updated",
        DELETED: "partner.deleted",

        DLQ: "partner.dlq",
    },

    OPERATOR: {
        CREATED: "operator.created",
        UPDATED: "operator.updated",
        DELETED: "operator.deleted",

        DLQ: "operator.dlq",
    },

    PAYMENT: {
        CREATED: "payment.created",
        COMPLETED: "payment.completed",
        FAILED: "payment.failed",

        DLQ: "payment.dlq",
    },

    WALLET: {
        CREATED: "wallet.created",
        CREDITED: "wallet.credited",
        DEBITED: "wallet.debited",

        DLQ: "wallet.dlq",
    },

    TRANSACTION: {
        CREATED: "transaction.created",
        FAILED: "transaction.failed",

        DLQ: "transaction.dlq",
    },

    NOTIFICATION: {
        EMAIL: "notification.email",
        SMS: "notification.sms",
        PUSH: "notification.push",

        DLQ: "notification.dlq",
    },

} as const;
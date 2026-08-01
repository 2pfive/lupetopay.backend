export const ROUTING_KEYS = {

    AUTH: {
        USER_CREATED: "auth.user.created",
        USER_UPDATED: "auth.user.updated",

        DLQ: "auth.dlq",
        RETRY: "auth.retry",
    },

    PARTNER: {
        CREATED: "partner.created",
        UPDATED: "partner.updated",
        DELETED: "partner.deleted",

        DLQ: "partner.dlq",
        RETRY: "partner.retry",
    },

    OPERATOR: {
        CREATED: "operator.created",
        UPDATED: "operator.updated",
        DELETED: "operator.deleted",

        DLQ: "operator.dlq",
        RETRY: "operator.retry",
    },

    PAYMENT: {
        CREATED: "payment.created",
        COMPLETED: "payment.completed",
        FAILED: "payment.failed",

        DLQ: "payment.dlq",
        RETRY: "payment.retry",
    },

    WALLET: {
        CREATED: "wallet.created",
        CREDITED: "wallet.credited",
        DEBITED: "wallet.debited",

        DLQ: "wallet.dlq",
        RETRY: "wallet.retry",
    },

    TRANSACTION: {
        CREATED: "transaction.created",
        FAILED: "transaction.failed",

        DLQ: "transaction.dlq",
        RETRY: "transaction.retry",
    },

    NOTIFICATION: {
        EMAIL: "notification.email",
        SMS: "notification.sms",
        PUSH: "notification.push",

        DLQ: "notification.dlq",
        RETRY: "notification.retry",
    },

} as const;
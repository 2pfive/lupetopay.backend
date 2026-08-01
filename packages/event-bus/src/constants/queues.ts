export const QUEUES = {

    AUTH: "auth.queue",
    AUTH_DLQ: "auth.dlq",

    PARTNER: "partner.queue",
    PARTNER_DLQ: "partner.dlq",

    OPERATOR: "operator.queue",
    OPERATOR_DLQ: "operator.dlq",

    PAYMENT: "payment.queue",
    PAYMENT_DLQ: "payment.dlq",

    WALLET: "wallet.queue",
    WALLET_DLQ: "wallet.dlq",

    TRANSACTION: "transaction.queue",
    TRANSACTION_DLQ: "transaction.dlq",

    NOTIFICATION: "notification.queue",
    NOTIFICATION_DLQ: "notification.dlq",

} as const;
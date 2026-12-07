export const QUEUES = {
    AUTH: "auth.queue",
    AUTH_DLQ: "auth.dlq",
    AUTH_RETRY: "auth.retry",

    PARTNER: "partner.queue",
    PARTNER_DLQ: "partner.dlq",
    PARTNER_RETRY: "partner.retry",

    OPERATOR: "operator.queue",
    OPERATOR_DLQ: "operator.dlq",
    OPERATOR_RETRY: "operator.retry",

    PAYMENT: "payment.queue",
    PAYMENT_DLQ: "payment.dlq",
    PAYMENT_RETRY: "payment.retry",

    WALLET: "wallet.queue",
    WALLET_DLQ: "wallet.dlq",
    WALLET_RETRY: "wallet.retry",

    TRANSACTION: "transaction.queue",
    TRANSACTION_DLQ: "transaction.dlq",
    TRANSACTION_RETRY: "transaction.retry",

    NOTIFICATION: "notification.queue",
    NOTIFICATION_DLQ: "notification.dlq",
    NOTIFICATION_RETRY: "notification.retry",

    // Copie de tous les événements (clé « # ») pour le journal d'événements de la console d'administration.
    AUDIT: "audit.queue",

} as const;
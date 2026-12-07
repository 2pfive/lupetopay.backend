import { EXCHANGES } from "../constants/exchanges.js";
import { QUEUES } from "../constants/queues.js";
import { ROUTING_KEYS } from "../constants/routingKeys.js";

export type QueueType =
    | "main"
    | "retry"
    | "dlq";

export interface QueueDefinition {

    name: string;

    type: QueueType;

    durable: boolean;

    maxPriority?: number;

    deadLetterExchange?: string;

    deadLetterRoutingKey?: string;

    messageTtl?: number;

    maxLength?: number;

}

export class QueueTopology {

    static getAll(): QueueDefinition[] {

        return [

            // =========================
            // AUTH
            // =========================

            {
                name: QUEUES.AUTH,
                type: "main",
                durable: true,
                maxPriority: 10,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.AUTH.RETRY,
            },

            {
                name: QUEUES.AUTH_RETRY,
                type: "retry",
                durable: true,
                messageTtl: 5000,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.AUTH.USER_CREATED,
            },

            {
                name: QUEUES.AUTH_DLQ,
                type: "dlq",
                durable: true,
            },

            // =========================
            // PARTNER
            // =========================

            {
                name: QUEUES.PARTNER,
                type: "main",
                durable: true,
                maxPriority: 10,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.PARTNER.RETRY,
            },

            {
                name: QUEUES.PARTNER_RETRY,
                type: "retry",
                durable: true,
                messageTtl: 5000,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.PARTNER.CREATED,
            },

            {
                name: QUEUES.PARTNER_DLQ,
                type: "dlq",
                durable: true,
            },

            // =========================
            // OPERATOR
            // =========================

            {
                name: QUEUES.OPERATOR,
                type: "main",
                durable: true,
                maxPriority: 10,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.OPERATOR.RETRY,
            },

            {
                name: QUEUES.OPERATOR_RETRY,
                type: "retry",
                durable: true,
                messageTtl: 5000,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.OPERATOR.CREATED,
            },

            {
                name: QUEUES.OPERATOR_DLQ,
                type: "dlq",
                durable: true,
            },

            // =========================
            // PAYMENT
            // =========================

            {
                name: QUEUES.PAYMENT,
                type: "main",
                durable: true,
                maxPriority: 10,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.PAYMENT.RETRY,
            },

            {
                name: QUEUES.PAYMENT_RETRY,
                type: "retry",
                durable: true,
                messageTtl: 5000,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.PAYMENT.CREATED,
            },

            {
                name: QUEUES.PAYMENT_DLQ,
                type: "dlq",
                durable: true,
            },

            // =========================
            // WALLET
            // =========================

            {
                name: QUEUES.WALLET,
                type: "main",
                durable: true,
                maxPriority: 10,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.WALLET.RETRY,
            },

            {
                name: QUEUES.WALLET_RETRY,
                type: "retry",
                durable: true,
                messageTtl: 5000,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.WALLET.CREATED,
            },

            {
                name: QUEUES.WALLET_DLQ,
                type: "dlq",
                durable: true,
            },

            // =========================
            // TRANSACTION
            // =========================

            {
                name: QUEUES.TRANSACTION,
                type: "main",
                durable: true,
                maxPriority: 10,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.TRANSACTION.RETRY,
            },

            {
                name: QUEUES.TRANSACTION_RETRY,
                type: "retry",
                durable: true,
                messageTtl: 5000,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.TRANSACTION.CREATED,
            },

            {
                name: QUEUES.TRANSACTION_DLQ,
                type: "dlq",
                durable: true,
            },

            // =========================
            // NOTIFICATION
            // =========================

            {
                name: QUEUES.NOTIFICATION,
                type: "main",
                durable: true,
                maxPriority: 10,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.NOTIFICATION.RETRY,
            },

            {
                name: QUEUES.NOTIFICATION_RETRY,
                type: "retry",
                durable: true,
                messageTtl: 5000,
                deadLetterExchange: EXCHANGES.MAIN,
                deadLetterRoutingKey: ROUTING_KEYS.NOTIFICATION.EMAIL,
            },

            {
                name: QUEUES.NOTIFICATION_DLQ,
                type: "dlq",
                durable: true,
            },

            // =========================
            // AUDIT (journal d'événements)
            // =========================

            {
                name: QUEUES.AUDIT,
                type: "main",
                durable: true,
                // borne la file si le consommateur du journal est arrêté :
                // les plus anciens messages sont alors écartés, jamais les services métier bloqués
                maxLength: 100000,
            },

        ];

    }

}
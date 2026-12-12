import { EXCHANGES } from "../constants/exchanges.js";
import { QUEUES } from "../constants/queues.js";
import { ROUTING_KEYS } from "../constants/routingKeys.js";

export interface BindingDefinition {

    exchange: string;

    queue: string;

    routingKey: string;

}

export class BindingTopology {

    private static bindMainQueue(
        queue: string,
        routingKeys: string[]
    ): BindingDefinition[] {

        return routingKeys.map((routingKey) => ({

            exchange: EXCHANGES.MAIN,

            queue,

            routingKey,

        }));

    }

    private static bindRetryQueue(
        queue: string,
        routingKey: string
    ): BindingDefinition {

        return {

            exchange: EXCHANGES.MAIN,

            queue,

            routingKey,

        };

    }

    private static bindDeadLetterQueue(
        queue: string,
        routingKey: string
    ): BindingDefinition {

        return {

            exchange: EXCHANGES.MAIN,

            queue,

            routingKey,

        };

    }

    static getAll(): BindingDefinition[] {

        return [

            // =========================
            // AUTH
            // =========================

            ...this.bindMainQueue(

                QUEUES.AUTH,

                [
                    ROUTING_KEYS.AUTH.USER_CREATED,
                    ROUTING_KEYS.AUTH.USER_UPDATED,
                ]

            ),

            this.bindRetryQueue(

                QUEUES.AUTH_RETRY,

                ROUTING_KEYS.AUTH.RETRY

            ),

            this.bindDeadLetterQueue(

                QUEUES.AUTH_DLQ,

                ROUTING_KEYS.AUTH.DLQ

            ),

            // =========================
            // PARTNER
            // =========================

            ...this.bindMainQueue(

                QUEUES.PARTNER,

                [
                    ROUTING_KEYS.PARTNER.CREATED,
                    ROUTING_KEYS.PARTNER.UPDATED,
                    ROUTING_KEYS.PARTNER.DELETED,
                ]

            ),

            this.bindRetryQueue(

                QUEUES.PARTNER_RETRY,

                ROUTING_KEYS.PARTNER.RETRY

            ),

            this.bindDeadLetterQueue(

                QUEUES.PARTNER_DLQ,

                ROUTING_KEYS.PARTNER.DLQ

            ),

            // =========================
            // OPERATOR
            // =========================

            ...this.bindMainQueue(

                QUEUES.OPERATOR,

                [
                    ROUTING_KEYS.OPERATOR.CREATED,
                    ROUTING_KEYS.OPERATOR.UPDATED,
                    ROUTING_KEYS.OPERATOR.DELETED,
                ]

            ),

            this.bindRetryQueue(

                QUEUES.OPERATOR_RETRY,

                ROUTING_KEYS.OPERATOR.RETRY

            ),

            this.bindDeadLetterQueue(

                QUEUES.OPERATOR_DLQ,

                ROUTING_KEYS.OPERATOR.DLQ

            ),

            // =========================
            // PAYMENT
            // =========================

            ...this.bindMainQueue(

                QUEUES.PAYMENT,

                [
                    ROUTING_KEYS.PAYMENT.CREATED,
                    ROUTING_KEYS.PAYMENT.COMPLETED,
                    ROUTING_KEYS.PAYMENT.FAILED,
                    ROUTING_KEYS.OPERATOR.COLLECTION_UPDATED,
                ]

            ),

            this.bindRetryQueue(

                QUEUES.PAYMENT_RETRY,

                ROUTING_KEYS.PAYMENT.RETRY

            ),

            this.bindDeadLetterQueue(

                QUEUES.PAYMENT_DLQ,

                ROUTING_KEYS.PAYMENT.DLQ

            ),

            // =========================
            // WALLET
            // =========================

            ...this.bindMainQueue(

                QUEUES.WALLET,

                [
                    ROUTING_KEYS.WALLET.CREATED,
                    ROUTING_KEYS.WALLET.CREDITED,
                    ROUTING_KEYS.WALLET.DEBITED,
                ]

            ),

            this.bindRetryQueue(

                QUEUES.WALLET_RETRY,

                ROUTING_KEYS.WALLET.RETRY

            ),

            this.bindDeadLetterQueue(

                QUEUES.WALLET_DLQ,

                ROUTING_KEYS.WALLET.DLQ

            ),

            // =========================
            // TRANSACTION
            // =========================

            ...this.bindMainQueue(

                QUEUES.TRANSACTION,

                [
                    ROUTING_KEYS.TRANSACTION.CREATED,
                    ROUTING_KEYS.TRANSACTION.FAILED,
                ]

            ),

            this.bindRetryQueue(

                QUEUES.TRANSACTION_RETRY,

                ROUTING_KEYS.TRANSACTION.RETRY

            ),

            this.bindDeadLetterQueue(

                QUEUES.TRANSACTION_DLQ,

                ROUTING_KEYS.TRANSACTION.DLQ

            ),

            // =========================
            // NOTIFICATION
            // =========================

            ...this.bindMainQueue(

                QUEUES.NOTIFICATION,

                [
                    ROUTING_KEYS.NOTIFICATION.EMAIL,
                    ROUTING_KEYS.NOTIFICATION.SMS,
                    ROUTING_KEYS.NOTIFICATION.PUSH,
                    // paiements terminés : webhook marchand + notification du dashboard
                    ROUTING_KEYS.PAYMENT.COMPLETED,
                    ROUTING_KEYS.PAYMENT.FAILED,
                ]

            ),

            this.bindRetryQueue(

                QUEUES.NOTIFICATION_RETRY,

                ROUTING_KEYS.NOTIFICATION.RETRY

            ),

            this.bindDeadLetterQueue(

                QUEUES.NOTIFICATION_DLQ,

                ROUTING_KEYS.NOTIFICATION.DLQ

            ),

            // =========================
            // AUDIT : copie de tous les messages, retries et DLQ compris.
            // Le consommateur ne doit jamais échouer : ses propres retries
            // reviendraient dans cette même file.
            // =========================

            ...this.bindMainQueue(

                QUEUES.AUDIT,

                ["#"]

            ),

        ];

    }

}
import { QUEUES } from "../constants/queues.js";

export class RetryTopology {

    static getAll() {

        return [

            {
                queue: QUEUES.AUTH,
                retryQueue: "auth.retry",
                ttl: 5000,
            },

            {
                queue: QUEUES.PARTNER,
                retryQueue: "partner.retry",
                ttl: 5000,
            },

            {
                queue: QUEUES.OPERATOR,
                retryQueue: "operator.retry",
                ttl: 5000,
            },

            {
                queue: QUEUES.PAYMENT,
                retryQueue: "payment.retry",
                ttl: 5000,
            },

            {
                queue: QUEUES.WALLET,
                retryQueue: "wallet.retry",
                ttl: 5000,
            },

            {
                queue: QUEUES.TRANSACTION,
                retryQueue: "transaction.retry",
                ttl: 5000,
            },

            {
                queue: QUEUES.NOTIFICATION,
                retryQueue: "notification.retry",
                ttl: 5000,
            },

        ];

    }

}
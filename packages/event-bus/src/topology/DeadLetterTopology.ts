import { QUEUES } from "../constants/queues.js";

export class DeadLetterTopology {

    static getAll() {

        return [

            {
                queue: QUEUES.AUTH,
                deadLetterQueue: QUEUES.AUTH_DLQ,
            },

            {
                queue: QUEUES.PARTNER,
                deadLetterQueue: QUEUES.PARTNER_DLQ,
            },

            {
                queue: QUEUES.OPERATOR,
                deadLetterQueue: QUEUES.OPERATOR_DLQ,
            },

            {
                queue: QUEUES.PAYMENT,
                deadLetterQueue: QUEUES.PAYMENT_DLQ,
            },

            {
                queue: QUEUES.WALLET,
                deadLetterQueue: QUEUES.WALLET_DLQ,
            },

            {
                queue: QUEUES.TRANSACTION,
                deadLetterQueue: QUEUES.TRANSACTION_DLQ,
            },

            {
                queue: QUEUES.NOTIFICATION,
                deadLetterQueue: QUEUES.NOTIFICATION_DLQ,
            },

        ];

    }

}
import { QUEUES } from "../constants/queues.js";
import { ROUTING_KEYS } from "../constants/routingKeys.js";
import { QueueGroup } from "./QueueGroup.js";

export const QUEUE_GROUPS: QueueGroup[] = [

    {
        mainQueue: QUEUES.PAYMENT,
        retryQueue: QUEUES.PAYMENT_RETRY,
        deadLetterQueue: QUEUES.PAYMENT_DLQ,

        eventRoutingKeys: [

            ROUTING_KEYS.PAYMENT.CREATED,
            ROUTING_KEYS.PAYMENT.COMPLETED,
            ROUTING_KEYS.PAYMENT.FAILED,

        ],

        retryRoutingKey: ROUTING_KEYS.PAYMENT.RETRY,

        deadLetterRoutingKey: ROUTING_KEYS.PAYMENT.DLQ,

    },

    // AUTH
    // WALLET
    // PARTNER
    // OPERATOR
    // TRANSACTION
    // NOTIFICATION

];
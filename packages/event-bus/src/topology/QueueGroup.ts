export interface QueueGroup {

    mainQueue: string;

    retryQueue: string;

    deadLetterQueue: string;

    eventRoutingKeys: string[];

    retryRoutingKey: string;

    deadLetterRoutingKey: string;

}
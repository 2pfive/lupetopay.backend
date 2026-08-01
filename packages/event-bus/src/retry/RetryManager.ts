import { Event } from "../interfaces/event.interface.js";

export class RetryManager {

    static readonly MAX_RETRY = 3;

    static canRetry<T>(event: Event<T>): boolean {

        return event.metadata.retryCount < this.MAX_RETRY;

    }

    static increment<T>(event: Event<T>): Event<T> {

        return {

            ...event,

            metadata: {

                ...event.metadata,

                retryCount: event.metadata.retryCount + 1,

            },

        };

    }

}
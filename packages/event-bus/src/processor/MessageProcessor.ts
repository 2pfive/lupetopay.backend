import publisher from "../publisher/publisher.js";

import { Event } from "../interfaces/event.interface.js";

import { RetryManager } from "../retry/RetryManager.js";

import { EventValidator } from "../validator/EventValidator.js";

export class MessageProcessor {

    static async process<T>(
        event: Event<T>,
        callback: (event: Event<T>) => Promise<void> | void
    ): Promise<void> {

        EventValidator.validate(event);

        try {

            await callback(event);

        } catch (error) {

            if (RetryManager.canRetry(event)) {

                const retryEvent = RetryManager.increment(event);

                await publisher.publish(retryEvent);

                console.warn(
                    ` Retry ${retryEvent.metadata.retryCount}/${RetryManager.MAX_RETRY}`
                );

                return;
            }

            throw error;

        }

    }

}
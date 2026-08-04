import publisher from "../publisher/publisher.js";

import { Event } from "../interfaces/event.interface.js";

import { RetryManager } from "../retry/RetryManager.js";
import { RetryAction } from "../retry/RetryAction.js";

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

            const result = RetryManager.evaluate(event);

            switch (result.action) {

                case RetryAction.RETRY:

                    console.warn(

                        `🔄 Retry ${result.event.metadata.retryCount}/${RetryManager.getMaxRetry()} dans ${result.delay} ms`

                    );

                    await publisher.publish(

                        result.event,

                        {

                            expiration: result.delay,

                        }

                    );

                    return;

                case RetryAction.DLQ:

                    console.error(

                        " Nombre maximal de tentatives atteint. Envoi vers la Dead Letter Queue."

                    );

                    throw error;

                case RetryAction.DROP:

                    console.warn(

                        " Message abandonné."

                    );

                    return;

            }

        }

    }

}
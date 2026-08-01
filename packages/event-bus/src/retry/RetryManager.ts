import { Event } from "../interfaces/event.interface.js";

import { ExponentialRetryStrategy } from "./ExponentialRetryStrategy.js";
import { RetryStrategy } from "./RetryStrategy.js";
import { DEFAULT_RETRY_POLICY } from "./RetryPolicy.js";

import { RetryAction } from "./RetryAction.js";
import { RetryResult } from "./RetryResult.js";

export class RetryManager {

    private static strategy: RetryStrategy =
        new ExponentialRetryStrategy();

    static use(strategy: RetryStrategy): void {

        this.strategy = strategy;

    }

    static getMaxRetry(): number {

        return DEFAULT_RETRY_POLICY.maxRetry;

    }

    static canRetry<T>(event: Event<T>): boolean {

        return event.metadata.retryCount < this.getMaxRetry();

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

    static nextDelay(retryCount: number): number {

        return this.strategy.nextDelay(retryCount);

    }

    static evaluate<T>(event: Event<T>): RetryResult<Event<T>> {

        if (!this.canRetry(event)) {

            return {

                action: RetryAction.DLQ,

                event,

            };

        }

        const retryEvent = this.increment(event);

        return {

            action: RetryAction.RETRY,

            event: retryEvent,

            delay: this.nextDelay(
                retryEvent.metadata.retryCount
            ),

        };

    }

}
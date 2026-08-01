import { RetryStrategy } from "./RetryStrategy.js";
import { DEFAULT_RETRY_POLICY } from "./RetryPolicy.js";

export class ExponentialRetryStrategy
    implements RetryStrategy {

    nextDelay(
        retryCount: number
    ): number {

        return Math.min(

            DEFAULT_RETRY_POLICY.initialDelay *

            Math.pow(

                DEFAULT_RETRY_POLICY.multiplier,

                retryCount

            ),

            DEFAULT_RETRY_POLICY.maxDelay

        );

    }

}
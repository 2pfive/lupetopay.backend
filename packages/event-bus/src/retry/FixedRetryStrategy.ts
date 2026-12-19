import { RetryStrategy } from "./RetryStrategy.js";
import { DEFAULT_RETRY_POLICY } from "./RetryPolicy.js";

export class FixedRetryStrategy
    implements RetryStrategy {

    nextDelay(): number {

        return DEFAULT_RETRY_POLICY.initialDelay;

    }

}
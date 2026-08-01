export interface RetryPolicy {

    maxRetry: number;

    initialDelay: number;

    multiplier: number;

    maxDelay: number;

}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {

    maxRetry: 3,

    initialDelay: 1000,

    multiplier: 2,

    maxDelay: 30000,

};
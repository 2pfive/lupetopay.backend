export interface RetryStrategy {

    nextDelay(
        retryCount: number
    ): number;

}
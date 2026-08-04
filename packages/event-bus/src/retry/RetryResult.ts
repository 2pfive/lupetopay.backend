import { RetryAction } from "./RetryAction.js";

export interface RetryResult<T> {

    action: RetryAction;

    event: T;

    delay?: number;

}
export interface Event<T = unknown> {
    id: string;

    type: string;

    version: string;

    occurredAt: string;

    source: string;

    payload: T;
}
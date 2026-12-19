import { EventMetadata } from "./metadata.interface.js";

export interface Event<T = unknown> {

    id: string;

    correlationId: string;

    traceId: string;

    type: string;

    version: string;

    occurredAt: string;

    source: string;

    metadata: EventMetadata;

    payload: T;

}
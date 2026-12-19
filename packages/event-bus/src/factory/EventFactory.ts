import crypto from "node:crypto";

import { Event } from "../interfaces/event.interface.js";
import { EVENT_VERSION } from "../constants/version.js";

export class EventFactory {

    /**
     * Création d'un nouvel événement.
     */
    static create<T>(
        type: string,
        source: string,
        payload: T,
    ): Event<T> {

        return {

            id: crypto.randomUUID(),

            correlationId: crypto.randomUUID(),

            traceId: crypto.randomUUID(),

            type,

            version: EVENT_VERSION,

            occurredAt: new Date().toISOString(),

            source,

            metadata: {

                contentType: "application/json",

                priority: 0,

                retryCount: 0,

                ttl: undefined,

                persistent: true,

            },

            payload,

        };

    }

    /**
     * Création d'un événement à partir d'un événement existant.
     * Le correlationId est conservé.
     * Un nouveau traceId est généré.
     */
    static from<TPayload, TNewPayload>(
        event: Event<TPayload>,
        type: string,
        source: string,
        payload: TNewPayload
    ): Event<TNewPayload> {

        return {

            id: crypto.randomUUID(),

            correlationId: event.correlationId,

            traceId: crypto.randomUUID(),

            type,

            version: event.version,

            occurredAt: new Date().toISOString(),

            source,

            metadata: {

                contentType: "application/json",

                priority: event.metadata.priority,

                retryCount: event.metadata.retryCount,

                ttl: event.metadata.ttl,

                persistent: event.metadata.persistent,

            },

            payload,

        };

    }

}
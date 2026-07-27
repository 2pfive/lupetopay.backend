import crypto from "node:crypto";

import { Event } from "../interfaces/event.interface.js";

export class EventFactory {

    static create<T>(
        type: string,
        source: string,
        payload: T
    ): Event<T> {

        return {

            id: crypto.randomUUID(),

            type,

            version: "1.0",

            occurredAt: new Date().toISOString(),

            source,

            payload,

        };

    }

}
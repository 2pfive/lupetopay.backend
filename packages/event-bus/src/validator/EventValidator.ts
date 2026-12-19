import { Event } from "../interfaces/event.interface.js";

import { InvalidEventException } from "../exceptions/InvalidEventException.js";

export class EventValidator {

    static validate<T>(event: Event<T>): void {

        if (!event) {
            throw new Error("L'événement est vide.");
        }

        if (!event.id) {
            throw new InvalidEventException(
                "Le champ 'id' est obligatoire."
            );
        }

        if (!event.type) {
            throw new Error("Le champ 'type' est obligatoire.");
        }

        if (!event.version) {
            throw new Error("Le champ 'version' est obligatoire.");
        }

        if (!event.occurredAt) {
            throw new Error("Le champ 'occurredAt' est obligatoire.");
        }

        if (!event.source) {
            throw new Error("Le champ 'source' est obligatoire.");
        }

        if (!event.metadata) {
            throw new Error("Le champ 'metadata' est obligatoire.");
        }

        if (!event.payload) {
            throw new Error("Le champ 'payload' est obligatoire.");
        }

    }

}
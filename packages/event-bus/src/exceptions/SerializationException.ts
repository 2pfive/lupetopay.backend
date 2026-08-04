import { EventBusException } from "./EventBusException.js";

export class SerializationException extends EventBusException {

    constructor(message: string) {

        super(message);

        this.name = "SerializationException";

    }

}
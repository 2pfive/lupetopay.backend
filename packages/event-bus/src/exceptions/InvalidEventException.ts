import { EventBusException } from "./EventBusException.js";

export class InvalidEventException extends EventBusException {

    constructor(message: string) {

        super(message);

        this.name = "InvalidEventException";

    }

}

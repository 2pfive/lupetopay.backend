import { EventBusException } from "./EventBusException.js";

export class RabbitMQException extends EventBusException {

    constructor(message: string) {

        super(message);

        this.name = "RabbitMQException";

    }

}
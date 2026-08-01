export class EventBusException extends Error {

    constructor(message: string) {

        super(message);

        this.name = "EventBusException";

    }

}
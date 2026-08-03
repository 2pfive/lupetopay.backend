import rabbitmq from "../config/rabbitmq.js";
import topologyManager from "../topology/TopologyManager.js";

export class LifecycleManager {

    async initialize(): Promise<void> {

        console.log(" Connecting RabbitMQ...");

        await rabbitmq.connect();

        console.log(" Initializing topology...");

        await topologyManager.initialize();

        console.log(" Event Bus is ready.");

    }

    async shutdown(): Promise<void> {

        console.log(" Shutting down Event Bus...");

        await rabbitmq.close();

    }

}
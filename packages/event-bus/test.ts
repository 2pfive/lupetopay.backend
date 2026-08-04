import { EventBus } from "./src/EventBus.js";

async function main() {
    const eventBus = new EventBus();

    await eventBus.initialize();

    console.log("✅ EventBus Ready");

    process.stdin.resume();
}

main().catch(console.error);
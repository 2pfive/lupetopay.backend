# 🚀 @lupetopay/event-bus

<div align="center">

![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-4.x-orange)
![Node.js](https://img.shields.io/badge/Node.js-22+-green)
![License](https://img.shields.io/badge/License-MIT-yellow)

**Enterprise Event Bus built on RabbitMQ for LupetoPay Microservices**

</div>

---

# 📖 Overview

`@lupetopay/event-bus` is a reusable package that standardizes asynchronous communication between LupetoPay microservices.

It provides a unified API for publishing and consuming events while abstracting RabbitMQ implementation details.

The package was designed following enterprise software architecture principles, ensuring scalability, maintainability and reliability.

---

# ✨ Features

- ✅ RabbitMQ abstraction
- ✅ Event Bus facade
- ✅ Publisher / Subscriber
- ✅ Automatic RabbitMQ topology creation
- ✅ Event Factory
- ✅ Event Metadata
- ✅ Correlation ID
- ✅ Trace ID
- ✅ Retry Strategy
- ✅ Retry Manager
- ✅ Event Validation
- ✅ Automatic Reconnection
- ✅ Dead Letter Queue ready
- ✅ Retry Queue ready
- ✅ TypeScript support

---

# 🏗 Architecture

```
                     EventBus
                        │
        ┌───────────────┼───────────────┐
        │               │               │
    Publisher      Subscriber      Topology
        │               │               │
        └───────────────┼───────────────┘
                        │
                    RabbitMQ
                        │
      ┌─────────────────┼─────────────────┐
      │                 │                 │
 Auth Queue      Payment Queue      Wallet Queue
      │                 │                 │
      └─────────────────┼─────────────────┘
                        │
               Notification Queue
```

---

# 📦 Installation

```bash
npm install @lupetopay/event-bus
```

---

# ⚙ Requirements

- Node.js 22+
- RabbitMQ 4+
- TypeScript 5+

---

# 🚀 Quick Start

## Initialize EventBus

```ts
import { EventBus } from "@lupetopay/event-bus";

const eventBus = new EventBus();

await eventBus.initialize();
```

---

## Publish an Event

```ts
const event = EventFactory.create(

    ROUTING_KEYS.PAYMENT.CREATED,

    SERVICES.PAYMENT,

    {

        paymentId: 1,

        amount: 5000,

    }

);

await eventBus.publish(event);
```

---

## Subscribe

```ts
await eventBus.subscribe(

    QUEUES.PAYMENT,

    ROUTING_KEYS.PAYMENT.CREATED,

    async (event) => {

        console.log(event.payload);

    }

);
```

---

# 📁 Project Structure

```
src/

├── config/
├── constants/
├── exceptions/
├── factory/
├── interfaces/
├── lifecycle/
├── processor/
├── publisher/
├── retry/
├── subscriber/
├── topology/
├── validator/
├── EventBus.ts
└── index.ts
```

---

# 📡 RabbitMQ Topology

```
Exchange

↓

payment.queue

↓

payment.retry

↓

payment.dlq
```

The package automatically creates:

- Exchanges
- Queues
- Retry Queues
- Dead Letter Queues
- Bindings

---

# 📋 Event Structure

```ts
{

    id,

    correlationId,

    traceId,

    type,

    version,

    occurredAt,

    source,

    payload,

    metadata

}
```

---

# 🔁 Retry Strategy

Supported strategies:

- Fixed Retry
- Exponential Retry

Strategies can be changed dynamically.

```ts
RetryManager.use(

    new ExponentialRetryStrategy()

);
```

---

# 🛡 Event Validation

Each event is validated before publication and before consumption.

Validation includes:

- Event ID
- Version
- Timestamp
- Metadata
- Payload
- Source

---

# 📌 Design Patterns

The package implements several design patterns:

| Pattern | Usage |
|----------|-------|
| Factory | Event creation |
| Strategy | Retry strategies |
| Facade | EventBus |
| Singleton | RabbitMQ connection |
| Builder | RabbitMQ topology |
| Separation of Concerns | Package architecture |

---

# 🔄 Retry Flow

```
Publisher

↓

Exchange

↓

Queue

↓

Consumer

↓

Success
│
└──────────────► ACK

Failure
│
▼

Retry Queue

↓

Main Queue

↓

Failure

↓

Dead Letter Queue
```

---

# 📚 API

## EventBus

| Method | Description |
|----------|-------------|
| initialize() | Initialize RabbitMQ |
| publish() | Publish an event |
| subscribe() | Subscribe to a queue |

---

## RetryManager

| Method |
|---------|
| evaluate() |
| canRetry() |
| increment() |
| nextDelay() |
| use() |

---

## Publisher

| Method |
|---------|
| publish() |

---

## Subscriber

| Method |
|---------|
| subscribe() |

---

# 🧪 Tests

```
tests/

publisher.test.ts

subscriber.test.ts

retry.test.ts

topology.test.ts

eventbus.test.ts
```

---

# 🔐 Reliability

The package provides:

- Automatic reconnection
- Persistent messages
- Retry management
- Dead Letter Queue support
- Correlation IDs
- Trace IDs
- Event validation

---

# 📈 Future Improvements

- Health Check
- Metrics
- OpenTelemetry
- Event Registry
- Schema Registry
- Dashboard

---

# 👥 Authors

**LupetoPay Engineering Team**

- Backend Team
- Platform Team

---

# 📄 License

MIT License
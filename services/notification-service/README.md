# 📩 LupetoPay Notification Service

Le **Notification Service** est un microservice de la plateforme **LupetoPay** chargé de gérer l'ensemble des notifications envoyées aux utilisateurs et partenaires.

## Fonctionnalités

- 📧 Envoi d'e-mails
- 📱 Notifications Push
- 💬 Envoi de SMS
- 🔔 Consommation d'événements RabbitMQ
- 📜 Journalisation des notifications
- 📊 Historique des notifications

---

# Technologies

- Node.js
- TypeScript
- Express.js
- Prisma ORM
- RabbitMQ
- Nodemailer
- Pino Logger

---

# Structure du projet

```
notification-service/
│
├── prisma/
├── src/
│   ├── config/
│   ├── controllers/
│   ├── dto/
│   ├── middlewares/
│   ├── routes/
│   ├── services/
│   ├── templates/
│   ├── types/
│   ├── utils/
│   ├── app.ts
│   └── server.ts
│
├── .env
├── package.json
├── tsconfig.json
└── README.md
```

---

# Installation

```bash
npm install
```

---

# Variables d'environnement

Créer un fichier `.env` :

```env
PORT=3004

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=
```

---

# Lancer le projet

Mode développement :

```bash
npm run dev
```

Compilation :

```bash
npm run build
```

Production :

```bash
npm start
```

---

# Vérification

Une fois le serveur lancé :

```
GET /health
```

Réponse :

```json
{
  "service": "notification-service",
  "status": "UP",
  "timestamp": "2026-07-20T20:00:00.000Z"
}
```

---

# Roadmap

- [x] Initialisation du projet
- [x] Configuration Express
- [x] Endpoint Health Check
- [ ] Prisma
- [ ] RabbitMQ
- [ ] Email Service
- [ ] SMS Service
- [ ] Push Notification Service
- [ ] Notification History
- [ ] Docker
- [ ] Tests unitaires
- [ ] Documentation API

---

# Auteur

Projet développé dans le cadre de la plateforme **LupetoPay**.
# LupétoPay : cas d'utilisation du Marchand API et de l'Administrateur

Les numéros sont ceux du tableau 2 des corrections du mémoire. La mention « commun » signale les 9 cas partagés par les deux acteurs.

| Acteur | Nombre de cas |
|---|---|
| Marchand API | 29 |
| Administrateur | 21 |

## Marchand API (29 cas)

| N° | Cas d'utilisation | Paquetage |
|---|---|---|
| UC1.1 | S'inscrire | 1. Partenaires et espaces de travail |
| UC1.2 | Créer un espace de travail | 1. Partenaires et espaces de travail |
| UC1.3 | Gérer les membres | 1. Partenaires et espaces de travail |
| UC1.4 | Répondre à une invitation | 1. Partenaires et espaces de travail |
| UC1.5 | Effectuer une demande marchande | 1. Partenaires et espaces de travail |
| UC1.6 | Compléter le dossier KYC | 1. Partenaires et espaces de travail |
| UC1.7 | Suivre sa demande | 1. Partenaires et espaces de travail |
| UC2.1 | S'authentifier **(commun)** | 2. Sécurité et authentification |
| UC2.2 | Se déconnecter **(commun)** | 2. Sécurité et authentification |
| UC2.3 | Modifier son mot de passe **(commun)** | 2. Sécurité et authentification |
| UC2.4 | Réinitialiser son mot de passe **(commun)** | 2. Sécurité et authentification |
| UC2.5 | Activer la double authentification **(commun)** | 2. Sécurité et authentification |
| UC2.6 | Générer une clé API | 2. Sécurité et authentification |
| UC2.7 | Consulter les clés API | 2. Sécurité et authentification |
| UC2.8 | Révoquer une clé API | 2. Sécurité et authentification |
| UC2.9 | Configurer les adresses IP autorisées | 2. Sécurité et authentification |
| UC3.1 | Créer une application marchande | 3. Applications et passerelle de paiement |
| UC3.2 | Gérer une application marchande | 3. Applications et passerelle de paiement |
| UC4.1 | Tester un paiement en sandbox | 4. Environnement de test et mise en production |
| UC4.2 | Demander la mise en production | 4. Environnement de test et mise en production |
| UC4.3 | Décider d'une mise en production (propriétaire de l’espace) | 4. Environnement de test et mise en production |
| UC5.1 | Consulter les transactions **(commun)** | 5. Suivi et réconciliation |
| UC5.2 | Rechercher une transaction **(commun)** | 5. Suivi et réconciliation |
| UC6.1 | Configurer une URL de webhook | 6. Webhooks et notifications |
| UC6.2 | Consulter l'historique des webhooks | 6. Webhooks et notifications |
| UC6.3 | Consulter ses notifications | 6. Webhooks et notifications |
| UC6.4 | Régler ses notifications | 6. Webhooks et notifications |
| UC7.1 | Consulter le tableau de bord **(commun)** | 7. Administration et supervision |
| UC7.2 | Filtrer les données **(commun)** | 7. Administration et supervision |

## Administrateur (21 cas)

| N° | Cas d'utilisation | Paquetage |
|---|---|---|
| UC1.8 | Traiter une demande marchande | 1. Partenaires et espaces de travail |
| UC1.9 | Examiner un dossier KYC | 1. Partenaires et espaces de travail |
| UC1.10 | Définir une politique KYC | 1. Partenaires et espaces de travail |
| UC1.11 | Consulter les comptes marchands | 1. Partenaires et espaces de travail |
| UC1.12 | Gérer le statut d'un compte | 1. Partenaires et espaces de travail |
| UC1.13 | Suspendre un espace de travail | 1. Partenaires et espaces de travail |
| UC2.1 | S'authentifier **(commun)** | 2. Sécurité et authentification |
| UC2.2 | Se déconnecter **(commun)** | 2. Sécurité et authentification |
| UC2.3 | Modifier son mot de passe **(commun)** | 2. Sécurité et authentification |
| UC2.4 | Réinitialiser son mot de passe **(commun)** | 2. Sécurité et authentification |
| UC2.5 | Activer la double authentification **(commun)** | 2. Sécurité et authentification |
| UC2.10 | Consulter les journaux de sécurité | 2. Sécurité et authentification |
| UC2.11 | Gérer les administrateurs et leurs rôles | 2. Sécurité et authentification |
| UC5.1 | Consulter les transactions **(commun)** | 5. Suivi et réconciliation |
| UC5.2 | Rechercher une transaction **(commun)** | 5. Suivi et réconciliation |
| UC5.3 | Auditer une transaction | 5. Suivi et réconciliation |
| UC7.1 | Consulter le tableau de bord **(commun)** | 7. Administration et supervision |
| UC7.2 | Filtrer les données **(commun)** | 7. Administration et supervision |
| UC7.3 | Consulter les statistiques transactionnelles | 7. Administration et supervision |
| UC7.4 | Gérer les opérateurs | 7. Administration et supervision |
| UC7.5 | Consulter le journal des événements | 7. Administration et supervision |

Trois cas n'apparaissent pas ici, car ils relèvent d'autres acteurs : Initier un paiement et Consulter le statut d'un paiement (Application Marchande), Réconcilier les paiements (Temps).

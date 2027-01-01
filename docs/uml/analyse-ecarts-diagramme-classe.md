# LupétoPay : analyse des écarts du diagramme de classes

Comparaison entre le diagramme initial (astah) et le code : les 6 schémas Prisma, les routes et les services. Le diagramme V2 complet, avec attributs et énumérations, est dans [diagramme-classe-v2.puml](diagramme-classe-v2.puml).

## 1. Synthèse

Le diagramme initial décrit une application monolithique à 12 classes. Le code est découpé en 6 services, chacun avec sa base de données. Les écarts les plus structurants sont :

1. **`Transaction` est éclatée** en `Paiement` (vue marchand) et `Collecte` (vue opérateur), chacune avec son historique.
2. **L'appartenance à un espace de travail est inversée** : un compte possède et rejoint plusieurs espaces, avec un rôle par espace.
3. **Le KYC est devenu paramétrable** : politique, exigences, soumissions, tentatives.
4. **La relation demande / KYC est inversée** : c'est le dossier KYC qui porte les demandes.
5. **`Notification` recouvre trois concepts** : e-mail/SMS, notification dans l'interface, webhook.
6. **`Rapport` n'est pas implémenté** : la page `Rapports.vue` est vide et aucun service ne l'expose.

## 2. Écarts classe par classe

| Diagramme initial | Dans le code | Verdict |
|---|---|---|
| `Utilisateur` (abstraite) | `AdminAccount` et `ClientAccount`, sans héritage en base. 2FA, mot de passe temporaire, sessions ajoutés | À garder comme généralisation conceptuelle (`Compte`) |
| `Administrateur` (`role`, `permissions`) | Rôles et permissions sont des classes (`AdminRole`, `AdminPermission`, plusieurs à plusieurs) | À refaire |
| `ClientAPI` | Scindé en `ClientAccount` (identité) et `ProfilMerchant` (raison sociale, secteur, adresse) | À scinder |
| `EspaceDeTravail` | `Workspace` avec propriétaire, statut, membres, invitations | Fortement enrichi |
| `ApplicationMarchande` | `MerchantApplications` + URL de redirection, IP autorisées, secret webhook, demandes de mise en production, audit | Fortement enrichi |
| `ApiKey` | Secret haché, nom, expiration | Modifié |
| `Transaction` | `Payment`, `PaymentStatusHistory`, `OperatorCollection`, `OperatorCollectionEvent` | À remplacer |
| `Opérateur Mobile Money` | `Operator` + interface `CollectionProvider` (seul MTN CG implémenté) | Modifié |
| `Notification` | `Notification`, `NotificationTemplate`, `NotificationLog`, `WebhookDelivery`, `WorkspaceNotification` | À scinder |
| `KYCProfile` | Ajout de `type`, `step`, politique. `pays` et `adresseLegale` sont partis dans `ProfilMerchant` | Modifié |
| `KYCDocument` | Rattaché à une soumission d'exigence ; contenu dans un champ JSON `data` | À refaire |
| `DemandeMarchande` | Statut `INITIEE` ajouté, historique des décisions | Modifié |
| `Rapport` | Absent | À retirer, ou stéréotyper `«prévu»` |

### Nouvelles classes absentes du diagramme

`MembreEspace`, `InvitationEspace`, `PolitiqueKYC`, `ExigenceKYC`, `SoumissionExigence`, `TentativeKYC`, `HistoriqueDemande`, `DemandeMiseEnProduction`, `IdentiteExterne`, `Session`, `CodeRecuperation`, `JournalAudit`, `JournalSecurite`, `JournalActiviteClient`, `JournalEvenement`, `ReglageNotification`.

## 3. Associations et multiplicités

| Association initiale | Réalité du code |
|---|---|
| ClientAPI `1..*` / `1` EspaceDeTravail | Propriétaire `1` / `0..*` espaces, et membres en `*..*` via la classe-association `MembreEspace` |
| ClientAPI `1` crée `0..*` Application | L'application appartient à un **espace** ; le créateur n'est qu'un attribut `created_by` |
| Application `1` possède `0..1` ApiKey | `0..*` clés ; une seule clé **de production** active |
| Application `1` génère `0..*` Transaction | Conservée, par identifiant entre services |
| Transaction `0..*` traitée par `1` Opérateur | `Paiement 1` / `0..1` `Collecte` `0..*` / `1` `Operateur` |
| Transaction `1` déclenche `0..*` Notification | `Paiement 1` / `0..*` `LivraisonWebhook` (une par type d'événement) |
| ClientAPI `1` effectue `0..*` Demande | La demande passe par le `DossierKYC` de l'espace |
| Demande `1` / `1` KYCProfile | `DossierKYC 1` / `1..*` Demandes |
| KYCProfile `1` contient `0..*` Document | Deux niveaux : dossier, soumissions, documents |
| Administrateur `1` traite `0..*` Demande | La traçabilité est portée par `HistoriqueDemande.admin_id` |
| ClientAPI consulte Rapport | Disparaît |

## 4. Règles métier à corriger sur le diagramme

- La note « un marchand ne peut être supprimé que s'il n'a jamais été actif » ne correspond à aucune route pour les comptes, qui changent de **statut**. Les espaces de travail changent de statut mais peuvent aussi être supprimés physiquement (`deleteWorkspace`, `auth.services.ts:1477`).
- La suppression d'une application est **logique** (`DISABLED`, avec code reçu par e-mail). La purge physique sert à annuler une création.
- Le passage en production exige une application `VALIDE`, au moins une IP autorisée et un espace éligible (KYC et demande validés).
- Une décision `VALIDEE` sur une demande exige un dossier KYC `VALIDATED`.
- `creerClientAPI()` côté administrateur n'existe plus : le client s'inscrit lui-même (formulaire ou Google).

## 5. Défauts de notation du diagramme initial

- `creerClientApi(data)()` et `Array(ClientApi)` ne sont pas de l'UML valide : écrire `creer(data) : ClientAPI` et `lister() : ClientAPI [0..*]`.
- `generePar : Utilisateur` est un attribut typé par une classe : le représenter par une association.
- `messageRetour : int` devrait être une chaîne.
- Les attributs `Enum` ne nomment pas leur type : déclarer des classes `«enumeration»`.
- Les opérations CRUD placées sur `Administrateur` mélangent l'acteur (cas d'utilisation) et la responsabilité de l'objet.

## 6. Choix de modélisation de la V2

- **Un paquetage par service.** Entre services il n'y a pas de clé étrangère : ces liens sont des associations simples stéréotypées `«id»`, navigables vers l'élément référencé. Une composition à travers deux bases serait fausse.
- **Composition** seulement quand la partie n'a pas de sens sans le tout, à l'intérieur d'un même service.
- **Opérations métier** placées sur les classes du domaine. Dans le code elles sont dans des classes de service (`PaymentService`, etc.) : la V2 est un modèle de conception, pas un reflet ligne à ligne.
- **Noms en français**, comme le diagramme initial.

## 7. Vues par domaine

### Identité et espaces

```mermaid
classDiagram
  class Compte {
    <<abstract>>
  }
  Compte <|-- CompteAdministrateur
  Compte <|-- CompteClient
  CompteAdministrateur "*" -- "*" RoleAdmin
  RoleAdmin "*" -- "*" PermissionAdmin
  CompteClient "1" -- "0..*" EspaceDeTravail : possède
  CompteClient "0..*" -- "0..*" EspaceDeTravail : membre de
  note for MembreEspace "Classe-association de « membre de »"
  MembreEspace "0..*" --> "0..1" RoleClient
  RoleClient "*" -- "*" PermissionClient
  EspaceDeTravail "1" *-- "0..*" InvitationEspace
  InvitationEspace "0..*" --> "1" RoleClient
```

### Onboarding et KYC

```mermaid
classDiagram
  ProfilMarchand "1" *-- "1" DossierKYC
  DossierKYC "0..*" --> "0..1" PolitiqueKYC
  PolitiqueKYC "1" *-- "0..*" ExigenceKYC
  DossierKYC "1" *-- "0..*" SoumissionExigence
  SoumissionExigence "0..*" --> "1" ExigenceKYC
  SoumissionExigence "1" *-- "0..*" DocumentKYC
  DossierKYC "1" *-- "0..*" TentativeKYC
  DossierKYC "1" -- "1..*" DemandeMarchande
  DemandeMarchande "1" *-- "0..*" HistoriqueDemande
```

### Applications, paiements et opérateurs

```mermaid
classDiagram
  ApplicationMarchande "1" *-- "0..*" UrlRedirection
  ApplicationMarchande "1" *-- "0..*" AdresseIpAutorisee
  ApplicationMarchande "1" *-- "0..1" SecretWebhook
  ApplicationMarchande "1" *-- "0..*" DemandeMiseEnProduction
  ApplicationMarchande "1" <-- "0..*" CleApi : «id»
  ApplicationMarchande "1" <-- "0..*" Paiement : «id»
  Paiement "1" *-- "0..*" HistoriqueStatutPaiement
  Paiement "1" -- "0..1" Collecte : «id»
  Paiement "1" <-- "0..*" LivraisonWebhook : «id»
  Operateur "1" -- "0..*" Collecte
  Collecte "1" *-- "0..*" EvenementCollecte
  class ConnecteurOperateur {
    <<interface>>
  }
  ConnecteurOperateur <|.. ConnecteurMtnMomo
  Collecte ..> ConnecteurOperateur : use
```

## 8. Points du code à clarifier

La V2 montre le code tel qu'il est. Ces points méritent une décision avant de la figer :

| Point | Constat |
|---|---|
| Deux mécanismes de rôle client | `ClientAccountRole` (global) et `WorkspaceMember.role` (par espace) coexistent |
| Statut de clé API | `ApiKey.status` est un `String` alors que l'énumération `apikey_status` est déclarée |
| `MerchantStatus` | Énumération déclarée dans partner-service sans champ qui l'utilise |
| `KycRequirement.code` | Unique sur toute la table : deux politiques ne peuvent pas partager le même code |
| `ExternalIdentity` | `account_id` et `client_account_id` font double emploi |
| `documentation_technique.md` | Décrit encore 2 microservices sur 6 |

# Revue de `diagramme-classe-v2.puml`

**État au 29/12/2026 :** les lignes 1 à 29 (sections A, B, C, E) sont appliquées au diagramme ; la section D reste à décider. Trois adaptations :
- Ligne 8 : `decided_by` désigne le **propriétaire de l'espace** (`production-request.service.ts`, `isOwner`), donc un `CompteClient` et non un administrateur.
- Lignes 15 et 16 : représentées par des contraintes en note (CL-55, ch. 2, § 7, p. 56-57) et non par des qualificateurs, faute de pouvoir vérifier leur rendu.
- Ligne 4 : la règle du code (dossier toujours créé avec le profil) est retenue ; le schéma permet encore `0..1`.

Point de vue retenu : conception, proche de l'implémentation (CL-01, ch. 2, § 8, p. 57).
Chemins des faits relatifs à `lupetopay.backend/services/`.

## A. Erreurs à corriger

| N° | Élément | Avant | Après | Fait constaté | Référence |
|----|---------|-------|-------|---------------|-----------|
| 1 | MembreEspace | classe ordinaire, 2 associations | classe-association entre CompteClient et EspaceDeTravail | `WorkspaceMember` : `@@id([workspace_id, account_id])`, porte `role_id`, `joined_at` | CL-36, ch. 2, § 4.5, p. 48 |
| 2 | Paiement / Collecte | navigable vers Paiement seulement | sans flèche (deux sens), `«id»` conservé | `Payment.operator_collection_id` (écrit dans `payment-service/src/payments/payment.service.ts:146`) et `OperatorCollection.payment_id` | CL-32, ch. 2, § 4.2, p. 46-47 |
| 3 | Paiement vers CleApi | `1` côté CleApi | `0..1` | `auth-service/src/api-keys/service.ts` `deleteApiKey` supprime physiquement une clé révoquée ou expirée ; les paiements gardent `api_key_id` | CL-30, ch. 2, § 4.1, p. 45-46 |
| 4 | ProfilMarchand / DossierKYC | `0..1` dossier | `1` (à confirmer : le schéma permet 0) | `partner-service/src/services/partner.service.ts:141-185` crée profil, dossier et demande dans la même transaction | CL-30, ch. 2, § 4.1, p. 45-46 |
| 5 | Compte *-- Session, JetonReinitialisation | composition | association | Pas de clé étrangère (`account_id` + `account_type`), aucune suppression de compte trouvée : durée de vie liée non démontrée | CL-40 et CL-42, ch. 2, § 4.9, p. 50-51 |
| 6 | CompteClient *-- IdentiteExterne | composition | association | `client_account_id` facultatif, sans cascade (le code le renseigne toujours, `auth.services.ts:652-682`) | CL-42, ch. 2, § 4.9, p. 50-51 |
| 7 | Espace courant | absent | CompteClient `0..*` → `0..1` EspaceDeTravail | `ClientAccount.last_workspace_id` | CL-16, ch. 2, § 8, p. 58 |
| 8 | Administrateur traitant | absent | associations `«id»` depuis DemandeMarchande, SoumissionExigence, DemandeMiseEnProduction vers CompteAdministrateur (`0..1`) | `assigned_admin_id`, `reviewed_by`, `decided_by` | CL-16, ch. 2, § 8, p. 58 ; `Hors livre (choix de projet)` pour `«id»` |
| 9 | Auteurs et demandeurs | absents | associations depuis ApplicationMarchande (créateur), DemandeMiseEnProduction (demandeur) vers CompteClient | `created_by`, `requested_by` (type de compte du créateur à vérifier) | CL-16, ch. 2, § 8, p. 58 |
| 10 | Paiement / Espace | absent | `/` association dérivée via ApplicationMarchande | `Payment.workspace_id` recopie celui de l'application | CL-35, ch. 2, § 4.4, p. 48 |
| 11 | LivraisonWebhook / Application | absent | `/` association dérivée via Paiement | `WebhookDelivery.application_id` | CL-35, ch. 2, § 4.4, p. 48 |
| 12 | JournalActiviteClient, JournalSecurite | classes isolées | associations `0..1` vers CompteClient (et Espace pour l'activité) | `account_id?`, `workspace_id?` ; pour JournalSecurite le compte peut être admin : viser `Compte` | CL-16, ch. 2, § 8, p. 58 |

## B. Contraintes manquantes (notes)

| N° | Élément | Avant | Après | Fait constaté | Référence |
|----|---------|-------|-------|---------------|-----------|
| 13 | Compte.email | `{unique}` sur la classe mère | unicité par sous-classe | deux tables, `email @unique` dans chacune | CL-55, ch. 2, § 7, p. 56-57 |
| 14 | Héritage de Compte | sans contrainte | `{complete, disjoint}` | seules tables `AdminAccount` et `ClientAccount` | CL-54, ch. 2, § 7, p. 56 |
| 15 | Paiement | rien | référence unique par application (ou qualificateur) | `@@unique([application_id, merchant_reference])` | CL-37, ch. 2, § 4.6, p. 49 |
| 16 | LivraisonWebhook | `0..*` par paiement | qualificateur `typeEvenement`, `0..1` | `@@unique([payment_id, event_type])` | CL-37, ch. 2, § 4.6, p. 49 |
| 17 | SoumissionExigence | rien | une soumission par (dossier, exigence) | `@@unique([kyc_id, requirement_id])` ; classe-association possible | CL-55, ch. 2, § 7, p. 56-57 |
| 18 | CleApi | rien | une seule clé de production active par application | `api-keys/service.ts:141-150` | CL-55, ch. 2, § 7, p. 56-57 |
| 19 | Mise en production, demande validée | rien | 2 notes d'invariant | analyse § 4 (non revérifié dans le code) | CL-55, ch. 2, § 7, p. 56-57 |
| 20 | ModeleNotification.nom | sans contrainte | `{unique}` | `name String @unique` | CL-55, ch. 2, § 7, p. 56-57 |

## C. Lisibilité et cohérence

| N° | Élément | Avant | Après | Fait constaté | Référence |
|----|---------|-------|-------|---------------|-----------|
| 21 | Diagramme unique | environ 45 classes | une vue par paquetage | taille du fichier ; l'analyse § 7 le fait déjà en Mermaid | CL-08, ch. 2, § 8, p. 60 |
| 22 | Paquetage « Notifications et traçabilité » | mélange auth et notification | classes rangées dans le paquetage de leur service | contredit « un paquetage par service » (analyse § 6) | `Hors livre (choix de projet)` |

## D. À décider avec vous

- **Compte abstrait sans opération abstraite** : `Livre discutable` (CL-27, ch. 2, § 2.1, p. 38). La norme UML l'accepte ; conserver est défendable.
- **Flèches MembreEspace, InvitationEspace → RoleClient, DossierKYC → PolitiqueKYC, SoumissionExigence → ExigenceKYC** : Prisma déclare aussi le sens inverse. Les retirer, sauf si la navigabilité à sens unique est un choix de conception (CL-32, ch. 2, § 4.2, p. 46-47).
- **ProfilMarchand *-- DossierKYC** : aucune suppression de profil trouvée ; la composition n'est pas prouvée (CL-42, ch. 2, § 4.9, p. 50-51).
- **Paiement → ApplicationMarchande `1`** : un administrateur peut purger une application (`app-merchant-service/src/app.services.ts:244-283`) ; si elle a des paiements, ils deviennent orphelins. Bug possible du code plutôt que du diagramme.
- **Suppression d'espace** : l'analyse § 4 dit que les espaces ne changent que de statut, or `deleteWorkspace` (`auth.services.ts:1477`) les supprime. L'analyse est à corriger ; les compositions Espace → membres et invitations restent justes.
- **Deux mécanismes de rôle client** (global et par espace) : représentés fidèlement, à trancher côté métier.

## E. Attributs et opérations complétés (29/12/2026)

Demande : retrouver les attributs et les opérations, comme sur le diagramme initial. Lignes appliquées.

| N° | Élément | Avant | Après | Fait constaté | Référence |
|----|---------|-------|-------|---------------|-----------|
| 23 | Attributs de toutes les classes | liste partielle | colonnes des schémas, avec multiplicité et valeur par défaut | `*/prisma/schema.prisma` | CL-12, ch. 2, § 2.4, p. 40-41 |
| 24 | Opérations | noms seuls | paramètres et type de retour | méthodes des services TypeScript, renommées en français (sauf `ConnecteurOperateur`) | CL-18, ch. 2, § 2.5, p. 42 (type de retour : `Livre discutable`) |
| 25 | Créations et recherches (`creer`, `inscrire`, `resoudre`, `verifier`…) | opérations d'instance | opérations de classe, soulignées | elles s'exécutent sans objet préalable | CL-13, ch. 2, § 2.6, p. 43 |
| 26 | `Compte.id` | affiché sur cette seule classe | retiré ; identifiants omis partout, clés étrangères portées par les associations | incohérence entre classes | CL-16, ch. 2, § 8, p. 58 ; omission des UUID : `Hors livre (choix de projet)` |
| 27 | Noms d'association | sans sens de lecture | flèche de lecture | plusieurs associations relient CompteClient et EspaceDeTravail | CL-31, ch. 2, § 4.2, p. 46 |
| 28 | Journaux (activité, sécurité) | association sans stéréotype | `«id»` | `ClientActivityLog` et `SecurityLog` n'ont pas de clé étrangère | `Hors livre (choix de projet)` |
| 29 | ConnecteurMtnMomo | classe vide | réalise les 5 opérations de l'interface | `momo-collection.provider.ts:51` | CL-26, ch. 2, § 3, p. 44-45 |

**Lecture des opérations :** dans le code, ce sont des méthodes de services. Le diagramme les attribue à la classe qu'elles concernent, comme le faisait le diagramme initial ; les paramètres sont simplifiés (`donnees : Json` remplace les DTO).

## Conservé après contrôle
Cascades Prisma en composition (rôles exclus) : codes de récupération, membres, invitations, URL, IP, secret webhook, demandes de production, historiques, événements de collecte. PolitiqueKYC *-- ExigenceKYC (`kyc-policy.service.ts:76-78`). Aucun `get`/`set` (CL-19).

## Non vérifié
Rendu dans PlantUML lui-même (outil absent) : le SVG et le PDF sont dessinés depuis le `.puml` par `dessiner_diagramme.py` et ont été contrôlés à l'œil. Figures du livre.

# V3 cible : séparer les espaces de travail de l'authentification

Modèle : `diagramme-classe-v3-cible.puml`. **C'est une cible : le code actuel reste décrit par la V2**, où les espaces sont dans `auth-service`.
Livre : Charroux, Osmani, Thierry-Mieg, *UML 2, Pratique de la modélisation*, 2e éd., pages imprimées.

## Qui fait quoi

| Service | Question à laquelle il répond | Classes |
|---|---|---|
| `auth-service` | Qui es-tu ? | comptes, sessions, jetons, codes, identités externes, rôles administrateur, clés API, journaux |
| `workspace-service` (nouveau) | Où travailles-tu, avec qui, avec quels droits ? | EspaceDeTravail, MembreEspace, InvitationEspace, RoleClient, PermissionClient, NotificationEspace, DestinataireNotification, ReglageNotification |

## Changements par rapport à la V2

| N° | Élément | Avant (V2) | Après (V3) | Fait constaté | Référence |
|----|---------|-----------|-----------|---------------|-----------|
| 1 | 8 classes ci-dessus | paquetages d'`auth-service` | paquetage `workspace-service` | demande de l'auteur ; elles décrivent les espaces, pas l'identité | regroupement par domaine : ch. 2, § 2.3, p. 39 ; MA-33, ch. 6, p. 203-204 |
| 2 | possède, membre de, émet | associations internes, deux sens | `«id»`, navigables vers CompteClient | les comptes passent dans une autre base ; seul l'espace stocke l'identifiant | CL-32, ch. 2, § 4.2, p. 46-47 ; dépendances : MA-34, ch. 6, p. 204 ; `«id»` : `Hors livre (choix de projet)` |
| 3 | espace courant | association interne | `«id»` | `ClientAccount.last_workspace_id`, nécessaire au jeton | idem |
| 4 | MembreEspace | classe-association | inchangée, côté espaces | elle porte la date d'adhésion et le rôle | CL-36, ch. 2, § 4.5, p. 48 |
| 5 | Rôle global de CompteClient | association vers RoleClient | supprimée | ne sert que si le compte n'a aucun espace (`auth.services.ts:106-120`) ; un compte sans espace reçoit des droits par défaut | CL-06, ch. 2, § 8, p. 58-59 ; règle par défaut : `Hors livre (choix de projet)` |
| 6 | changerStatutEspace | opération de CompteAdministrateur | `changerStatut` d'EspaceDeTravail | l'état modifié est celui de l'espace | `Hors livre (choix de projet)` |
| 7 | NotificationEspace et ReglageNotification vers EspaceDeTravail | `«id»` entre paquetages | associations internes | même service désormais | CL-31, ch. 2, § 4.2, p. 46 |

La ligne 5 règle le « double mécanisme de rôle client » laissé à décider dans la revue de la V2.

## Conséquences si la cible est réalisée

| Sujet | Aujourd'hui | À prévoir |
|---|---|---|
| Connexion | le jeton contient l'espace courant, les rôles et les permissions, lus dans la même base | `auth-service` les demande à `workspace-service` ; décider du comportement si celui-ci ne répond pas |
| Accepter une invitation | création du compte et de l'adhésion dans une seule transaction (`workspace/index.ts:511`) | deux services : créer le compte, puis l'adhésion, avec reprise en cas d'échec |
| Suppression d'un compte | la base supprime en cascade ses espaces et adhésions | plus de cascade : publier un événement |
| E-mails de notification | adresses lues dans la même base | les demander à `auth-service` |
| Clés API | `assertApplicationAccess` lit l'espace en base (`api-keys/service.ts:87`) | interroger `workspace-service` |
| Autres services | 9 appels à `auth-service` pour les espaces ou leurs notifications (app-merchant, partner, payment, notification) | les rediriger, ainsi que les routes de la passerelle |

**Limite :** les deux services se connaissent mutuellement (l'espace désigne son propriétaire, le compte son espace courant). Le livre recommande de limiter ces dépendances (MA-34, ch. 6, p. 204). Règle proposée : `auth-service` n'appelle `workspace-service` que pour construire le jeton.

**Non traité :** les clés API restent dans `auth-service`. Elles seraient aussi défendables dans `app-merchant-service`, puisqu'elles appartiennent à une application.

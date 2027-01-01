# Diagramme de classes métier : justifications

Modèle : `diagramme-classe-metier.puml`. Point de vue conceptuel (CL-01, ch. 2, § 8, p. 57). Contenu repris de la V3 (`diagramme-classe-v3-cible.puml`), qui ne diffère de la V2 que par la séparation des espaces de travail.
**Principe :** le point de vue conceptuel « capture les concepts du domaine et les liens » entre eux, sans s'occuper de leur implémentation (ch. 2, § 8, p. 57). Chaque choix est donc justifié par une règle du domaine et par le livre, pas par le code.

Livre : Charroux, Osmani, Thierry-Mieg, *UML 2, Pratique de la modélisation*, 2e éd., pages imprimées.

## Choix par rapport à la V2

| N° | Élément | V2 | Diagramme métier | Règle du domaine | Référence |
|----|---------|----|------------------|---------------|-----------|
| 1 | Classes techniques | présentes | 12 retirées (liste plus bas) | mécanismes internes, que ni le marchand ni l'administrateur ne manipulent comme objets métier | CL-04 et CL-05, ch. 2, § 8, p. 58-59 |
| 2 | Compte, CompteAdministrateur, CompteClient | noms V2 | Utilisateur, Administrateur, MarchandAPI ; les autres classes gardent leur nom V2 | termes du mémoire, § 5.3.1 ; demande de l'auteur | CL-10, ch. 2, § 2.2, p. 38-39 |
| 3 | Administrateur et MarchandAPI | deux sous-classes | conservées, en couleur | chacune a ses opérations et associations propres | CL-53, ch. 2, § 8, p. 59 ; couleur : `Hors livre (choix de projet)` |
| 4 | Stéréotype `«id»` et paquetages par service | présents | retirés, remplacés par des paquetages métier (ci-dessous) | découpage technique, sans sens métier | `Hors livre (choix de projet)` |
| 5 | ApplicationMarchande et CleApi | association | composition | une clé n'a pas de sens sans son application et disparaît avec elle | CL-40, ch. 2, § 4.9, p. 50-51 |
| 6 | PermissionAdmin et PermissionClient | 2 classes | conservées | une permission a un code, une description, et se partage entre rôles | CL-15, ch. 2, § 8, p. 58 |
| 7 | Rôle global du client | présent | omis, seul le rôle dans l'espace reste | les droits d'un marchand dépendent de l'espace où il travaille | CL-06, ch. 2, § 8, p. 58-59 |
| 8 | LivraisonWebhook, NotificationEspace, DestinataireNotification, ReglageNotification | présentes | conservées sous leur nom V2 | webhook envoyé au marchand d'un côté, notifications du tableau de bord de l'autre | CL-04, ch. 2, § 8, p. 58-59 |
| 9 | Associations `/rattaché à` (Paiement, EspaceDeTravail) et `/concerne` (LivraisonWebhook, ApplicationMarchande) | dérivées | omises | elles se déduisent d'autres liens | CL-06, ch. 2, § 8, p. 58-59 |
| 10 | Flèches de navigabilité | présentes | retirées | sans intérêt au niveau conceptuel | CL-32, ch. 2, § 4.2, p. 46-47 |
| 11 | Rapport | absent | présent, noté « prévu, non implémenté à ce jour » | un utilisateur consulte des rapports ; concept prévu | CL-55, ch. 2, § 7, p. 56-57 |
| 12 | Propriétaire de l'espace | rôle | rôle et contrainte de non-transfert | un espace garde toujours son propriétaire d'origine | CL-55, ch. 2, § 7, p. 56-57 |
| 13 | DocumentKYC | `donnees : Json` | nomFichier, format, taille, url | un document se décrit par son nom, son format, sa taille et son adresse | CL-12, ch. 2, § 2.4, p. 40-41 |
| 14 | AdresseIpAutorisee, UrlRedirection, SecretWebhook | présentes | conservées | réglages propres à une application, qui disparaissent avec elle | CL-40, ch. 2, § 4.9, p. 50-51 |
| 15 | Attributs et opérations | complets | ceux de la V3, sauf empreintes, secrets internes, données de reprise et opérations internes entre services | détail ci-dessous | CL-04 et CL-05, ch. 2, § 8, p. 58-59 |
| 16 | Noms des associations | partiels | toutes nommées, avec sens de lecture | demande de l'auteur : diagramme illisible sans eux | CL-31, ch. 2, § 4.2, p. 46 |
| 17 | EspaceDeTravail et ProfilMarchand | `0..1` côté espace | `1` | un profil marchand décrit toujours un espace précis | CL-30, ch. 2, § 4.1, p. 45-46 |
| 18 | ConnecteurOperateur, ConnecteurMtnMomo, EvenementCollecte | dans `operator-service` | conservées, dans un paquetage « Opérateurs » | demande de l'auteur ; relier des opérateurs est le cœur d'un agrégateur, et l'interface montre comment en ajouter un | interface et réalisation : CL-25 et CL-26, ch. 2, § 3, p. 44-45 |
| 19 | MarchandAPI « effectue » DemandeMarchande | absente | association ajoutée, `1` et `0..*` | le marchand est l'auteur de la demande | association = verbe reliant des classes : ch. 2, § 8, p. 58 ; « n'omettre aucune association » : p. 59 ; CL-31, § 4.2, p. 46 |
| 20 | Création de DemandeMarchande | absente | opération de classe `creer(demandeur, dossier)` | une demande naît d'un marchand, pour un dossier | opération de classe soulignée : CL-13, ch. 2, § 2.6, p. 43 |
| 21 | MarchandAPI « gère » ProfilMarchand | lien sans nom | association nommée, `1` et `0..*` | le marchand gère le profil de chacun de ses espaces | mêmes règles que la ligne 19 |
| 22 | EspaceDeTravail et ses membres | `0..*` membres | `1..*` membres, et « possède » marqué `{subset}` | un espace n'existe pas sans membre ; son propriétaire en est le premier | multiplicité : CL-30, ch. 2, § 4.1, p. 45-46 ; `{subset}` : § 4.3, p. 47-48, et exemple du comité « présidé par un de ses membres », fig. 2.36, p. 57 |
| 23 | Operateur « communique via » ConnecteurOperateur | absente | association `1..*` et `0..1`, contrainte {actif seulement s'il a un connecteur} | chaque opérateur est joint par son propre connecteur ; un connecteur peut servir le même opérateur dans plusieurs pays | « Manque-t-il des chemins ? » : ch. 2, § 8, p. 59 ; contrainte : CL-55, § 7, p. 56-57 |
| 24 | Dépendance « use » de Collecte vers ConnecteurOperateur | présente | retirée | la collecte atteint le connecteur par son opérateur | chemin redondant : CL-06, ch. 2, § 8, p. 58. Elle reste juste dans la V2 et la V3 (classe cliente d'une interface, § 3, p. 45) |
| 25 | MarchandAPI « génère » CleApi | absente | association ajoutée, `1` et `0..*` | le marchand crée et révoque ses clés | association = verbe : ch. 2, § 8, p. 58 ; « n'omettre aucune association » : p. 59 |
| 26 | CleApi « authentifie » Paiement | `0..1` et `0..*` | `1` et `0..*`, avec contrainte | un paiement est toujours demandé avec une clé ; une application en a plusieurs, il faut donc savoir laquelle a servi | mêmes règles ; contrainte : § 4.3, p. 47-48 |
| 27 | Suppression d'une CleApi | libre | contrainte {une clé qui a servi est révoquée, jamais supprimée} | chaque paiement garde la clé qui l'a authentifié (multiplicité `1`) ; décision de l'auteur | règle non exprimable par la notation : CL-55, ch. 2, § 7, p. 56-57 |

Classes techniques retirées : Session, CodeRecuperation, JetonReinitialisation, IdentiteExterne, JournalSecurite, JournalActiviteClient, JournalEvenement, JournalAudit, JournalNotification, NotificationSortante, ModeleNotification, TentativeKYC. La classe RoleClient garde son seul lien avec les membres et les invitations.

Membres retirés : partout : `dateMiseAJour` ; Utilisateur : `secret2FA`, `dateActivation2FA`, `regenererCodesRecuperation`, `revoquerSession`, `revoquerAutresSessions` ; InvitationEspace : `jetonHash` ; CleApi : `secretHash` ; PolitiqueKYC : `systeme` ; ExigenceKYC : `systeme`, `configValidation`, `autoriseJson` ; SoumissionExigence : `valeurJson` ; DocumentKYC : `donnees` ; ApplicationMarchande : `purger`, `verifierConfiguration` ; Paiement : `metadonnees`, `idTransactionOperateur`, `tentativesEnvoi`, `transmettre`, `appliquerResultatCollecte` ; HistoriqueStatutPaiement : `source` ; Collecte : `executeur`, `referenceExecuteur`, `dateDerniereVerification` ; LivraisonWebhook : `prochaineTentative`, `dernierStatutHttp`, `signer`, `planifier`.

## Associations des acteurs et cycles

Le livre donne deux règles à tenir ensemble :

1. **Ne pas oublier de lien.** Les associations correspondent souvent à des verbes (p. 58). En testant les chemins, on se demande s'il en manque, et on n'omet aucune association (p. 59).
2. **Éviter, dans la plupart des cas, les chemins redondants**, ceux qui n'apportent aucune valeur au diagramme (p. 58).

Critère retenu : **un lien qui exprime une action ou une responsabilité propre est conservé ; un simple raccourci est retiré.** Quand deux liens doivent rester cohérents, une contrainte le dit.

Le livre utilise lui-même ce montage : un comité est relié deux fois à Personne, par « membre de » et par « préside », avec la contrainte `{subset}` (fig. 2.36, p. 57) ; de même pour le responsable d'un département (fig. 2.18, § 4.3, p. 47-48).

| Liens simultanés | Sens de chacun | Contrainte de cohérence |
|---|---|---|
| MarchandAPI « possède » et « membre de » EspaceDeTravail | propriété ; participation, avec un rôle | `{subset}` : le propriétaire est un des membres |
| MarchandAPI « possède » EspaceDeTravail et « gère » ProfilMarchand | propriété de l'espace ; responsabilité du dossier légal | {géré par le propriétaire de l'espace décrit} |
| MarchandAPI « gère » ProfilMarchand et « effectue » DemandeMarchande | responsabilité durable ; acte ponctuel, qui peut se répéter | {effectuée par le gérant du profil marchand} |
| MarchandAPI « demande » et « décide » DemandeMiseEnProduction | deux rôles, parfois tenus par deux personnes | {décidée par le propriétaire de l'espace} |
| MarchandAPI « crée » et EspaceDeTravail « regroupe » ApplicationMarchande | auteur ; rattachement | aucune |
| MarchandAPI « émet » et EspaceDeTravail « propose » InvitationEspace | auteur ; rattachement | aucune |
| MarchandAPI « génère » et ApplicationMarchande « utilise » CleApi | auteur ; rattachement | aucune |
| ApplicationMarchande « initie » et CleApi « authentifie » Paiement | origine du paiement ; preuve d'identité présentée | {clé de l'application qui initie le paiement} |
| Administrateur « traite » DemandeMarchande et « décide » HistoriqueDemande | responsable du suivi ; auteur de chaque décision | aucune |
| DossierKYC, PolitiqueKYC, ExigenceKYC, SoumissionExigence | ce qui est demandé ; ce qui est fourni | {exigence de la politique du dossier} |

Liens retirés, car simples raccourcis ou hors du domaine :

| Lien | Raison | Référence |
|---|---|---|
| MarchandAPI, espace courant | état de l'écran, pas un concept du domaine | point de vue conceptuel, p. 57 |

**Ordre des étapes :** un diagramme de classes ne montre pas dans quel ordre les objets sont créés (ch. 2, conclusion, p. 60). Le déroulement de la demande marchande relève d'un diagramme de séquence (ch. 3) ou d'activités (ch. 5).

## Paquetages métier

Règle : regrouper les classes par domaine ou par fonctionnalité (ch. 2, § 2.3, p. 39 ; MA-33, ch. 6, p. 203-204, définition ch. 1, § 2.5, p. 8). Le découpage lui-même est un choix de projet.

| Paquetage | Classes | Ce qui les réunit |
|---|---|---|
| Utilisateurs | Utilisateur, Administrateur, MarchandAPI, RoleAdmin, PermissionAdmin | qui utilise la plateforme |
| Espaces de travail | EspaceDeTravail, MembreEspace, InvitationEspace, RoleClient, PermissionClient | où le marchand travaille, et avec qui ; RoleClient n'est relié qu'aux membres et aux invitations |
| Conformité | ProfilMarchand, DossierKYC, PolitiqueKYC, ExigenceKYC, SoumissionExigence, DocumentKYC, DemandeMarchande, HistoriqueDemande | l'autorisation du marchand |
| Applications marchandes | ApplicationMarchande, CleApi, DemandeMiseEnProduction, AdresseIpAutorisee, UrlRedirection, SecretWebhook | l'intégration à l'API |
| Paiements | Paiement, HistoriqueStatutPaiement | l'encaissement demandé par le marchand |
| Opérateurs | Operateur, Collecte, EvenementCollecte, ConnecteurOperateur, ConnecteurMtnMomo | l'exécution chez l'opérateur mobile money |
| Notifications et rapports | NotificationEspace, DestinataireNotification, ReglageNotification, LivraisonWebhook, Rapport | l'information restituée |

Contrôle des dépendances (MA-34, ch. 6, p. 204) : 22 des 49 relations traversent un paquetage, dont 14 partent d'Utilisateurs. C'est attendu, car les acteurs interviennent dans presque tous les domaines ; aucune composition ne traverse un paquetage.

## Écarts avec le texte du mémoire

| Mémoire (§ 5.3) | Diagramme | Action proposée |
|---|---|---|
| Workspace, ApiKey | EspaceDeTravail, CleApi | renommer dans le texte |
| KYCProfile, KYCDocument | ProfilMarchand et DossierKYC, DocumentKYC | renommer dans le texte |
| Transaction, Opérateur Mobile Money | Paiement (et Collecte), Operateur | renommer dans le texte |
| Administrateur : attributs `role`, `permissions` | classe RoleAdmin associée | adapter le texte |
| Administrateur : création, modification et suppression des comptes Marchand API | seul le changement de statut existe dans le code | corriger le texte |
| ApiKey : `regenererCle` | `creer` et `revoquer` (une nouvelle clé de production révoque l'ancienne) | corriger le texte |
| Marchand API : date d'activation ; DemandeMarchande : date de soumission ; Transaction : type ; LivraisonWebhook : canal | absents du schéma pour ces classes | retirer du texte ou ajouter au code |
| Workspace : « une ou plusieurs » applications | `0..*` : un espace naît sans application | écrire « zéro ou plusieurs » |
| Demande et dossier rattachés au Workspace | rattachés par l'intermédiaire de ProfilMarchand | préciser le chemin |
| Non décrits | politique, exigences et soumissions KYC, invitations, historiques, demande de mise en production d'une application | ajouter une description |

La **demande marchande** (autorisation d'un espace de travail, décidée par l'administrateur) et la **demande de mise en production** (passage d'une application en production, décidée par le propriétaire de l'espace) sont deux choses différentes.

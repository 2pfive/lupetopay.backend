# Analyse du mémoire LupétoPay : points à corriger

Document analysé : `memoire_LupetoPay_corrige (1).docx` (31 décembre 2026). Il n'a pas été modifié.

Comparé à :
- la conception : `uml/diagramme-classe-metier` et `uml/justification-diagramme-metier.md` ;
- l'application : backend, portail marchand, console d'administration ;
- le livre : Charroux, Osmani, Thierry-Mieg, *UML 2, Pratique de la modélisation*, 2e éd. (« livre » ci-dessous).

Les emplacements sont donnés par section, figure ou citation. Les numéros de figure sont ceux des légendes dans le texte, pas ceux de la liste des figures (les deux ne concordent pas, voir D-01). Les numéros 13 à 18 étant utilisés deux fois, le sujet de la figure est précisé quand il peut y avoir un doute.

**Priorités**
- **P1** : à corriger absolument. Contenu absent, faux ou contradictoire.
- **P2** : à corriger. Écart avec la conception, l'application ou les règles UML.
- **P3** : forme.

---

## 1. Décisions prises

| N° | Question | Décision |
|---|---|---|
| Q1 | MTN et Airtel | Laissés tels qu'ils sont dans le mémoire. |
| Q2 | Fonctions annoncées mais non réalisées (liste en 3.3) | **Pas encore tranché.** Choix par défaut dans les corrections : retirées des cas d'utilisation et placées en perspectives. |
| Q3 | Architecture | Les espaces de travail passent dans un microservice séparé, Workspace-Service. Ce service n'existe pas encore dans le code : le chapitre 5 le décrit, le chapitre 6 précise que la séparation reste à réaliser. |
| Q4 | « Workspace » ou « Espace de travail » | « Espace de travail » partout. |

Les textes, tableaux et figures corrigés sont dans `corrections-memoire.md`.

---

## 2. P1 : contenu absent, faux ou contradictoire

### 2.1 Contenu absent

| N° | Où | Problème | Correction |
|---|---|---|---|
| A-01 | 5.2, « Figure 13 : Diagramme de classes du système » | **L'image du diagramme de classes n'est pas dans le document.** Il n'y a que la légende. | Insérer `diagramme-classe-metier` en page A3 paysage. Si c'est illisible, ajouter une vue par paquetage. |
| A-02 | Chapitre 6 | 18 autres légendes n'ont pas d'image : figures 17 (modèle physique), 18 à 20 (extraits de code), 22 à 28 (portail) et 30 à 36 (console). | Insérer les captures. |
| A-03 | Fin du document | **Aucune conclusion générale**, ni bilan, ni limites, ni perspectives. | La rédiger. Les fonctions non réalisées y ont leur place. |
| A-04 | Ouvrage entier | « PREMIÈRE PARTIE » est annoncée, mais il n'y a pas de deuxième partie. | Ajouter « DEUXIÈME PARTIE : RÉALISATION » avant le chapitre 6. |
| A-05 | 2.3, 2.7 et figure 1 | Le **diagramme de déploiement** est annoncé comme utilisé, mais il est absent. | Le produire à partir de `docker-compose.yml` (passerelle, services, PostgreSQL, RabbitMQ). Nœuds et artefacts : livre, annexe D, p. 240-241. |
| A-06 | Remerciements, sommaire, annexes, table des matières | Titres présents, sections vides. | Rédiger, puis générer les tables avec Word. |
| A-07 | Webographie | 3 références seulement, aucune bibliographie. Le livre UML et l'ouvrage sur 2TUP ne sont pas cités. | Ajouter une bibliographie et les documentations officielles utilisées (MTN MoMo, PostgreSQL, RabbitMQ, etc.). |
| A-08 | Chapitre 6 | Les tests sont annoncés par la méthode (2TUP), mais aucune section ne les présente. Le backend contient 3 fichiers de test, tous sur le bus de messages. | Ajouter une section « Tests » : scénarios vérifiés avec Postman et la console sandbox, résultats obtenus. N'y mettre que ce qui a été fait. |

### 2.2 Phrases à supprimer

Ces phrases montrent que le texte a été rédigé sans connaître l'application. Un jury les relèvera.

| N° | Où | Phrase | Remplacer par |
|---|---|---|---|
| A-09 | 5.3 | « aucun diagramme de communication final n'a été fourni avec les documents reçus […] afin de ne pas inventer des échanges » | Supprimer. Le diagramme est affiché juste après. |
| A-10 | 5.1.3 | « Les détails de routage […] doivent être interprétés à partir de l'implémentation effective » | « L'opérateur est déterminé par le numéro du payeur ou par le code opérateur transmis. » |
| A-11 | 5.1.5 | « les règles d'écart et de résolution doivent être précisées par l'implémentation » | « Le système interroge périodiquement l'opérateur pour les collectes sans réponse et met leur statut à jour. » |
| A-12 | 5.1.6 et 4.1, sixième catégorie | « doivent être décrits selon le code effectivement disponible », « signature éventuelle » | « Chaque webhook est signé (HMAC-SHA256). En cas d'échec, il est renvoyé jusqu'à 5 fois, après 30 s, 2 min, 10 min, 1 h et 6 h. » |
| A-13 | 5.4.2, Payment-Service | « La conception ne doit pas être confondue avec la preuve d'une implémentation complète » | Supprimer. |
| A-14 | 5.4.2, Operator-Service | « Les opérations décrites doivent correspondre aux connecteurs réellement développés et testés » | « Le connecteur MTN MoMo est réalisé. » |
| A-15 | 5.4 et 5.4.1 | « à condition que les interfaces […] soient appliquées de manière cohérente », « doivent être décrits selon les mécanismes effectivement présents » | « Les services communiquent par HTTP et par RabbitMQ. » |
| A-16 | 4.1, cinquième et septième catégories | « conformément aux fonctionnalités effectivement disponibles », « selon leur niveau réel d'implémentation » | Énoncer le besoin, sans réserve. |
| A-17 | 1.1 | « volumes nationaux avancés dans certaines versions du document » | Supprimer cette mention. |
| A-18 | Figure 15 | « Représentation fondée sur les composants identifiés dans le schéma fourni » | Disparaît avec la nouvelle figure (C-13). |

### 2.3 Erreurs de fait

| N° | Où | Écrit | Exact |
|---|---|---|---|
| A-19 | 2.6 | 2TUP proposé par « Hervé Roques et Fabrice Vallée » | **Pascal** Roques et **Franck** Vallée. |
| A-20 | 4.3, « Identification des cas » | « trente-cinq cas d'utilisation » | Le tableau 2 en contient **38** (7+8+2+5+6+2+8). Le nouveau tableau en compte **44**. |
| A-21 | 5.4.1 et 5.4.2 | App-Merchant-Service gère les Workspaces et les clés API | Dans la conception retenue, **Auth-Service** gère les comptes et les clés API, et **Workspace-Service** les espaces de travail, les membres et les invitations (dans le code actuel, tout est encore dans auth-service). App-Merchant-Service gère les applications, URL, adresses IP autorisées, secrets de webhook et demandes de mise en production. |
| A-22 | 5.4.2 | Partner-Service gère l'inscription des Marchands API | L'inscription est dans Auth-Service. Partner-Service gère profils marchands, dossiers KYC et demandes marchandes. |
| A-23 | 6.1.1 h | Mots de passe protégés par « Argon2 et bcrypt » | Mots de passe : **bcrypt**. Secrets des clés API : **Argon2id**. |
| A-24 | 1.4, 4.1.2 | Documentation « via Swagger » | Swagger n'est pas utilisé. La documentation est une page du portail, avec un PDF et une console sandbox pour tester les appels. |
| A-25 | 4.2, Administrateur | « examine les demandes d'inscription des Marchands API » | L'inscription est libre : le compte est actif dès sa création. L'administrateur examine les dossiers KYC et les demandes marchandes. |
| A-26 | 4.1.2, traçabilité | Les données « ne font l'objet d'aucune suppression » | Vrai pour les paiements. Faux en général : une application peut être supprimée définitivement avec ses clés, et le journal des événements est purgé. |
| A-27 | 4.1.2, performance | « moins de 100 ms », « moins de 2 secondes » | Aucune mesure n'est présentée. Ajouter les mesures, ou écrire « objectif visé ». |

---

## 3. P2 : écarts avec la conception et l'application

### 3.1 Chapitre 5.2 : description des classes

Le texte décrit 10 rubriques issues de l'ancien diagramme. Le nouveau compte **36 classes en 7 paquetages**, avec 49 relations. La section est à réécrire, paquetage par paquetage.

| N° | Dans le mémoire | Dans la conception actuelle |
|---|---|---|
| B-01 | Administrateur, attributs `role` et `permissions` | Associations vers `RoleAdmin` et `PermissionAdmin`. Un lien entre classes ne se met pas en attribut (livre, ch. 2, § 8, p. 58). |
| B-02 | Administrateur crée, modifie et supprime des comptes marchands | Il consulte, active ou suspend. Le marchand s'inscrit lui-même. |
| B-03 | `KYCProfile` et `KYCDocument` | `DossierKYC`, `DocumentKYC`, plus `ProfilMarchand`, `PolitiqueKYC`, `ExigenceKYC`, `SoumissionExigence`. |
| B-04 | « DemandeMarchande : demande d'autorisation de production » | Deux notions à séparer. `DemandeMarchande` : effectuée par le marchand, traitée par l'administrateur, sur le dossier KYC. `DemandeMiseEnProduction` : déposée par un membre pour une application, décidée par le **propriétaire de l'espace**. |
| B-05 | `ApiKey`, opération `regenererCle` | `CleApi`. Cette opération n'existe pas : une clé est générée, révoquée, et supprimée seulement si elle n'a jamais servi. |
| B-06 | `Transaction` | `Paiement` (demande du marchand) et `Collecte` (exécution chez l'opérateur), avec `HistoriqueStatutPaiement` et `EvenementCollecte`. |
| B-07 | « Opérateur Mobile Money » avec l'URL d'API | `Operateur`, relié à l'interface `ConnecteurOperateur`, réalisée par `ConnecteurMtnMomo` (livre, ch. 2, § 3, p. 44). |
| B-08 | `Notification`, envoyée vers l'URL de callback | Deux notions : `NotificationEspace` et `DestinataireNotification` (messages aux membres) ; `LivraisonWebhook` (message à l'application marchande). |
| B-09 | Absents | `EspaceDeTravail`, `MembreEspace`, `InvitationEspace`, `RoleClient`, `PermissionClient`, `AdresseIpAutorisee`, `UrlRedirection`, `SecretWebhook`. |
| B-10 | 5.3.2 : un Workspace « regroupe une ou plusieurs » applications | `0..*` : un espace vient d'être créé, il n'a pas encore d'application. |
| B-11 | 5.3.2 | Rien sur les membres. À ajouter : un espace a au moins un membre (`1..*`), et le propriétaire est le premier d'entre eux (`{subset}` ; livre, § 4.3, p. 47-48). |
| B-12 | 5.3.2 | À ajouter : `CleApi` authentifie `Paiement`, et une clé qui a servi est révoquée, jamais supprimée. |

**Texte proposé pour ouvrir la section**

> Le diagramme de classes présente la structure statique de LupétoPay d'un point de vue conceptuel. Il comprend trente-six classes réparties en sept paquetages : Utilisateurs, Espaces de travail, Conformité, Applications marchandes, Paiements, Opérateurs, Notifications et rapports. La classe abstraite Utilisateur est spécialisée en deux acteurs, l'Administrateur et le Marchand API. Le Marchand API possède des espaces de travail, dont il est le premier membre. Il y crée des applications marchandes et génère leurs clés API. Une application initie un paiement, authentifié par l'une de ses clés. Le paiement est exécuté par une collecte, traitée par un opérateur, qui communique au moyen de son connecteur.

### 3.2 Règle de mise en production

Le mémoire répète la même règle à sept endroits au moins (4.1, 4.2, 5.1.1, 5.3.1, 5.3.2, 5.4.2, 6.4). La formulation est à corriger, et à ne donner **qu'une fois** en entier.

| N° | Écrit | À écrire |
|---|---|---|
| B-13 | « Seul le propriétaire est habilité à initier la demande d'autorisation de production » | Un membre peut **demander** la mise en production d'une application. Le propriétaire **décide**. Le passage exige un dossier KYC et une demande marchande validés. |
| B-14 | Le Workspace reçoit l'autorisation | Le dossier est validé pour l'espace de travail, puis chaque **application** passe en production. |

### 3.3 Fonctions annoncées mais non trouvées dans l'application

À traiter selon la décision Q2.

| N° | Package | Cas d'utilisation | Constat |
|---|---|---|---|
| B-15 | P1 | Modifier un compte marchand, Supprimer un marchand, Réinitialiser les accès | La console permet de lister, consulter, activer et suspendre. Le marchand réinitialise lui-même son mot de passe. |
| B-16 | P4 | Configurer un scénario, Gérer les balances virtuelles, Réinitialiser, Activer / Désactiver le sandbox | Il n'y a **pas de simulateur interne** : le sandbox appelle l'environnement de test de MTN. Le portail offre une console pour envoyer des requêtes. |
| B-17 | P5 | Générer un reçu PDF | Absent. |
| B-18 | P5 | Réconcilier les transactions (Administrateur) | La réconciliation existe, mais elle est automatique et périodique. Le déclencheur est donc le temps, pas l'administrateur (livre, ch. 1, exercice 8, p. 33). |
| B-19 | P7 | Exporter, Générer un rapport, Gérer les frais, Surveiller la performance, Configurer les délais | Absents. La page « Rapports » du portail est vide. Le tableau de bord et les statistiques existent. |

Conséquence : le package 4 devient « Environnement de test », avec un seul cas, « Tester un paiement en sandbox ». Le « simulateur » est aussi à retirer de 4.1, 5.1.4, 5.4.2, du tableau 7, du diagramme d'activité (figure 10), des cas d'utilisation (première figure 15) et des composants (seconde figure 15).

### 3.4 Fonctions réalisées mais absentes du mémoire

Elles valorisent le travail et doivent entrer dans les cas d'utilisation.

| N° | Acteur | Cas à ajouter |
|---|---|---|
| B-20 | Marchand API | Inviter un membre, Gérer les membres et leurs rôles, Répondre à une invitation, Compléter le dossier KYC, Demander la mise en production, Décider d'une mise en production, Activer la double authentification, Régler ses notifications |
| B-21 | Administrateur | Gérer les administrateurs et leurs rôles, Définir une politique KYC, Gérer les opérateurs, Suspendre un espace de travail, Consulter le journal des événements |

### 3.5 Descriptions textuelles (tableaux 6 à 8)

Le texte annonce **deux** cas décrits, il y en a **trois**.

| N° | Tableau | Correction |
|---|---|---|
| B-22 | 6, Se connecter | Ajouter la double authentification : si elle est active, le système demande un code. « Se déconnecter » n'est pas un cas optionnel de « Se connecter » : ce sont deux cas indépendants. |
| B-23 | 7, Initier un paiement | L'application **échange sa clé API contre un jeton** valable 15 minutes, puis envoie la demande. |
| B-24 | 7, étapes 03 et SA3 | Le système vérifie la clé, l'application, l'espace de travail et l'adresse IP, pas seulement « le compte marchand ». |
| B-25 | 7, étapes 09 à 12 | **Le traitement est asynchrone.** Le système répond tout de suite avec la référence et le statut « en cours ». Le payeur valide sur son téléphone. Le statut final arrive ensuite par webhook ou par consultation. L'étape 12, « retourne le statut final », est fausse. |
| B-26 | 7, statuts | INITIÉE, EN_ATTENTE, SUCCÈS, ÉCHEC deviennent PENDING, PROCESSING, SUCCESSFUL, FAILED, EXPIRED, comme dans `StatutPaiement`. |
| B-27 | 7 | Ajouter l'alternative « référence marchande déjà utilisée » : le paiement existant est renvoyé. C'est l'idempotence décrite en 6.3.3. |
| B-28 | 8, Gérer les demandes | L'approbation **ne crée pas de compte marchand** : il existe déjà. Elle rend l'espace de travail éligible à la production. À corriger dans la postcondition, l'étape 06 et les données en sortie. |
| B-29 | 8 | Reprendre les vraies étapes : INITIEE, puis EN_ATTENTE (dossier KYC à compléter), puis VALIDEE ou REJETEE. |
| B-30 | 6 à 8 | Numérotation incohérente : « S'authentifier » est UC2.3 dans le tableau 7 et UC2.4 dans le tableau 8, alors que UC2.4 est « Se connecter » dans le tableau 6. |
| B-31 | 8 | SA4 (rejet) termine le cas en erreur métier. Séparer les alternatives, qui reviennent au nominal, des exceptions (livre, ch. 1, § 3.3, p. 12). |

### 3.6 Tableaux 1 à 5

| N° | Tableau | Correction |
|---|---|---|
| B-32 | 1 | « Accès sans documents juridiques : impossible » et « Confidentialité garantie » contredisent le texte prudent de 3.2 et 3.4. Nuancer, ou citer une source. |
| B-33 | 2 | P1 oublie le Marchand API (S'inscrire, Soumettre, Consulter le statut), présent dans la figure 12. |
| B-34 | 2 et figure 17 | P6 attribue la configuration du webhook à l'Administrateur et à l'Application Marchande. C'est le **Marchand API** qui la fait, comme le dit le tableau 4. |
| B-35 | 3 | Deux cas de P7 manquent : « Gérer les frais » et « Configurer les délais ». À retirer (Q2). |
| B-36 | 4 | Les cas sur les Workspaces n'existent ni dans le tableau 2 ni dans une figure. |

### 3.7 Chapitre 6

| N° | Où | Écrit | Constaté |
|---|---|---|---|
| B-37 | Tableau des schémas | app-merchant 4 tables ; notification 3 tables et 2 énumérations | **6** ; **7 et 3**. Les autres lignes sont justes. Le schéma d'auth-service contient 25 tables, dont 3 qui ne servent plus : 22 est le bon chiffre. |
| B-38 | Même tableau | app-merchant contient les clés d'API | Elles sont dans auth-service. |
| B-39 | 6.1.1 a | TypeScript 6.0.3 partout | 6.0 dans la plupart des modules, 5.9 dans event-bus et notification-service. |
| B-40 | 6.1.1 b | Node.js 25.2.1 | Les images Docker utilisent Node 24. À harmoniser. |
| B-41 | 6.1.1 e | PostgreSQL 18.2 | Vrai en local. L'image Docker est en version 17. |
| B-42 | 6.1.1 j | Docker sert surtout à RabbitMQ | Il exécute maintenant toute la plateforme. C'est à valoriser. |
| B-43 | 6.1.1 g | ECharts et ApexCharts dans les deux applications | ApexCharts n'est que dans le portail. |
| B-44 | Figure 16 | `payment-api/`, `frontend/`, `admin/` | Dossiers réels : `lupetopay.backend`, `lupeto.frontend`, `lupetopay.superadmin`. |
| B-45 | Figure 29 | La capture affiche « token d'1 heure » | La durée est de 15 minutes. Refaire la capture, sans le nom ni l'adresse électronique d'une personne réelle. |

---

## 4. P2 : diagrammes UML à refaire selon le livre

### 4.1 Cas d'utilisation

| N° | Figure | Problème | Correction et référence |
|---|---|---|---|
| C-01 | 13, 15, 16 | L'acteur s'appelle « Client API ». | « Marchand API », comme partout ailleurs. |
| C-02 | 14 à 18 | Un trait plein relie « S'authentifier » au cadre du système. | Un trait plein relie seulement un acteur à un cas (ch. 1, § 2.1, p. 3 ; exercice 2, p. 18). Utiliser `<<include>>`. |
| C-03 | 13 et 4.3 | Le texte déconseille d'inclure systématiquement « S'authentifier », mais la figure 13 le fait. | Garder l'inclusion : le livre la recommande quand l'accès est protégé (ch. 1, § 2.3, p. 5 ; exercice 7, p. 28). Corriger le texte. |
| C-04 | 13 | « Consulter les journaux » inclut « Configurer la whitelist IP ». | Aucun rapport entre les deux : supprimer. |
| C-05 | 16 | « Consulter » étend « Générer un reçu » ; la flèche est inversée. | La flèche va de l'extension vers le cas étendu (ch. 1, § 2.3, p. 5-7). |
| C-06 | 18 | « Tableau de bord » étend « Filtrer », qui étend « Exporter ». | Même règle : « Filtrer » étend « Consulter le tableau de bord ». |
| C-07 | 14 | L'opérateur Mobile Money est absent, alors que le tableau 7 le donne comme acteur secondaire. | L'ajouter : un système externe est un acteur (ch. 1, § 3.1, p. 9). |
| C-08 | 13 et 17 | « Application marchande » est un simple rectangle ; c'est un bonhomme dans la figure 14. | Même notation partout : bonhomme, ou rectangle «acteur» (ch. 1, § 2.1, p. 3-4). |
| C-09 | 12 à 18 | Le cadre du système n'a pas de nom. | Le nommer (ch. 1, § 2.1, p. 2-3). |

### 4.2 Séquence, activité, communication, composants

| N° | Figure | Problème | Correction et référence |
|---|---|---|---|
| C-10 | 6, 7, 8 | Ce sont des diagrammes de séquence **système**, mais ils montrent les services et les bases de données. | En analyse, le système est une boîte noire : une seule ligne de vie (ch. 3, exercice 7, p. 118). Refaire ainsi au chapitre 4. Mettre les versions détaillées au chapitre 5. |
| C-11 | 7 | « Sandbox inactif » mène à une erreur, ce qui interdirait la production. La réponse finale est synchrone. Operator-Service est absent. | Suivre B-23 à B-27. Messages asynchrones pour l'attente du payeur (ch. 3, exercice 3, p. 113). |
| C-12 | 8 | « Approuver » est placé dans la branche « Documents illisibles ». L'étape 8 crée un compte marchand. | Sortir la décision de cette branche et retirer l'étape 8. |
| C-13 | 15, composants | App-Merchant-Service et Operator-Service manquent, ainsi que le nouveau Workspace-Service. Payment-Service appelle les opérateurs directement. Un simulateur est dessiné. | Refaire avec les sept services : Payment-Service, puis Operator-Service, puis l'opérateur. Montrer les interfaces offertes et requises (annexe C, p. 238-239). |
| C-14 | 14, communication | Le paiement passe par Partner-Service. L'acteur est le marchand. Operator-Service est absent. Le texte de 5.3 décrit d'autres objets que la figure. | Partir de l'Application Marchande. Réécrire texte et figure ensemble, avec numérotation emboîtée (ch. 3, § 3.1, p. 103). Le cadre s'intitule `com`, pas `sd` (p. 87). |
| C-15 | 9, activité | « Compte inexistant » mène à « Soumettre le formulaire » au lieu d'un message d'erreur. Coquille « ActioEnregistrer log connexionn9 ». | Corriger, et écrire les gardes entre crochets (ch. 5, § 3.2, p. 164). |
| C-16 | 10, activité | En cas d'échec, le webhook n'est pas envoyé. Depuis « ATTENTE », deux sorties sans condition. | L'échec est aussi notifié. Une seule sortie doit être franchissable (ch. 5, § 3.2, p. 164). |
| C-17 | 11, activité | Aucune flèche ne relie « Soumettre » à « Recevoir la demande ». Après la décision, le dossier est remis « en attente ». | Ajouter l'arc. Remplacer par « Mettre à jour le statut du dossier ». |
| C-18 | 5, contexte | « Marchand » au lieu de « Marchand API ». Notifications par SMS. | Corriger le nom. Retirer « SMS » : seuls le courriel, les notifications du portail et les webhooks existent. |
| C-19 | 1 | Le titre annonce 14 types de diagrammes, la figure en montre 7. | Compléter la figure, ou changer le titre. |

---

## 5. P3 : forme

| N° | Point | Correction |
|---|---|---|
| D-01 | **Numérotation des figures** : 13 à 18 sont utilisées deux fois dans le texte. La liste des figures ne correspond pas et oublie le contexte et cinq figures de cas d'utilisation. | Utiliser les légendes automatiques de Word (42 figures en tout), puis générer la liste. |
| D-02 | Légende de la figure 18 : « Package 6 Webhooks & Notifications » | « Package 7 Administration & Reporting ». |
| D-03 | Tableaux 9 et 10 : dans la liste, mais sans légende dans le texte. | Ajouter les légendes. |
| D-04 | 5.3.1 et 5.3.2 se trouvent sous 5.2, avant 5.3. | Renuméroter en 5.2.1 et 5.2.2. |
| D-05 | Le paragraphe de la première catégorie de besoins (4.1) finit par « La deuxième catégorie concerne la sécurité… », répété juste après. | Supprimer la phrase en trop. |
| D-06 | Titres 2.7, 3.2.1, 3.2.2 et chapitres 5 et 6 numérotés à la main, « 2.7 » au niveau d'un chapitre. | Appliquer les styles Titre 1 à 3 avec numérotation automatique. |
| D-07 | « micro services » (19 fois) et « microservices » (3 fois) ; « demandes marchands » et « demandes marchandes ». | Choisir « microservices » et « demandes marchandes ». |
| D-08 | Résumé et abstract sans mots-clés. | En ajouter cinq ou six. |
| D-09 | Sigles manquants : OMG, UP, 2FA, ACID (et HMAC, MSISDN si les textes proposés ici sont repris). | Compléter la liste. |
| D-10 | Les figures 6 à 11 portent les dates d'export d'Astah, et des zones de texte recouvrent d'anciens noms. | Réexporter proprement depuis l'outil. |

---

## 6. Ordre de travail conseillé

1. Confirmer Q2.
2. Fixer la liste des cas d'utilisation : tableaux 2 à 5, puis figures 12 à 18.
3. Reporter les tableaux 6 à 8, puis les figures 6 à 11 qui en découlent.
4. Insérer le diagramme de classes et réécrire 5.2.
5. Refaire communication et composants, ajouter le déploiement, corriger 5.4.
6. Mettre à jour le chapitre 6 : chiffres, versions, captures, tests.
7. Rédiger la conclusion et la bibliographie.
8. Terminer par la numérotation et les tables.

L'ordre compte : chaque étape s'appuie sur la précédente, et le livre demande cette cohérence entre cas, séquences et classes (ch. 6, § 2.1, p. 191-194).

---

## 7. Limites de cette analyse

- Word n'est pas installé sur ce poste : la mise en page et les numéros de page n'ont pas été contrôlés.
- « Non trouvé dans l'application » vient d'une lecture du code. L'application n'a pas été exécutée.
- Les statistiques de la GSMA et les liens de la webographie n'ont pas été vérifiés.
- Les versions de Node.js, npm, Git et VS Code peuvent venir du poste de l'autre membre du binôme.

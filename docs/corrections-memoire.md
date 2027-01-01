# Corrections du mémoire LupétoPay

Textes, tableaux et figures prêts à reporter dans `memoire_LupetoPay_corrige (1).docx`. Le fichier Word n'a pas été modifié. Le détail des problèmes est dans `analyse-memoire.md`.

## Mode d'emploi

- Chaque correction indique **où** la faire. Le texte à coller est dans un bloc grisé.
- Les encadrés « Pour toi » ne vont pas dans le mémoire.
- Les figures sont aussi en images séparées dans `docs/figures-memoire/`, en PNG et en SVG.

## Choix appliqués

| Sujet | Décision |
|---|---|
| Espaces de travail | Placés dans un microservice séparé, Workspace-Service. L'architecture passe de six à **sept microservices**. |
| Vocabulaire | « Espace de travail » remplace « Workspace » partout, sauf dans le nom technique Workspace-Service. |
| MTN et Airtel | Inchangés. |
| Fonctions non trouvées dans l'application (reçu PDF, export, rapports, frais, etc.) | **Choix par défaut, à confirmer** : sorties des cas d'utilisation et placées dans les perspectives. |

> **Pour toi : Workspace-Service n'existe pas encore dans le code.** Dans l'application, les espaces de travail sont toujours gérés par Auth-Service. Le chapitre 5 (conception) peut décrire sept services. Le chapitre 6 (réalisation) doit rester exact : le texte proposé en 6.3 l'explique en deux phrases. Si vous réalisez la séparation avant la soutenance, il suffira de retirer ces deux phrases et de mettre à jour les tableaux.

---

# 1. Remplacements dans tout le document

| Rechercher | Remplacer par |
|---|---|
| Workspace, Workspaces | espace de travail, espaces de travail |
| micro service(s) | microservice(s) |
| demandes marchands | demandes marchandes |
| Client API (dans les figures) | Marchand API |
| whitelist IP, whitelisting | liste blanche d'adresses IP |
| package(s) | paquetage(s) |
| six microservices (chapitre 5 seulement) | sept microservices |

Accorder ensuite les phrases : « un Workspace peut être créé » devient « un espace de travail peut être créé ».

---

# 2. Chapitres 1 à 3

**1.1.** Supprimer la mention des « volumes nationaux avancés dans certaines versions du document ».

**1.4.** Remplacer « via Swagger » par « sur le portail développeur ».

**2.3 et figure 1.** Soit la figure montre les 14 types de diagrammes, soit son titre devient « Les diagrammes UML utilisés dans le projet ».

**2.6.** Remplacer « Hervé Roques et Fabrice Vallée » par :

> Pascal Roques et Franck Vallée

**Tableau 1.** Remplacer « Accès sans documents juridiques : impossible » et « Confidentialité garantie » par :

> Accès à la production : soumis aux procédures de vérification de chaque opérateur ou prestataire
>
> Confidentialité : assurée par le contrôle des accès, le chiffrement des échanges et la journalisation

---

# 3. Chapitre 4 : Analyse

## 3.1 Besoins fonctionnels (4.1)

**Première catégorie : remplacer tout le paragraphe.**

> La première catégorie concerne la gestion des Marchands API et de leurs espaces de travail. Un Marchand API s'inscrit librement, puis crée un ou plusieurs espaces de travail. Il est le propriétaire et le premier membre de chaque espace qu'il crée. Il peut y inviter d'autres membres et leur attribuer un rôle. Dès sa création, un espace de travail est utilisable en environnement Sandbox. L'accès à la production exige un dossier de conformité validé, propre à cet espace : KYC pour une personne physique, KYB pour une entreprise. Le propriétaire effectue la demande marchande et complète le dossier. L'administrateur examine le dossier, demande au besoin des compléments, puis accepte ou rejette la demande. La propriété d'un espace de travail n'est pas transférable et le propriétaire ne peut pas quitter son espace. L'administrateur peut suspendre un espace de travail, sans en changer le propriétaire.

> **Pour toi :** c'est le seul endroit où la règle du propriétaire est donnée en entier. Elle est répétée environ sept fois dans le mémoire : la supprimer ailleurs et renvoyer à la section 4.1.

**Troisième catégorie : remplacer les deux dernières phrases du paragraphe.**

> La plateforme valide la requête, vérifie la clé API, l'application, l'espace de travail et l'adresse IP d'origine, enregistre le paiement, puis transmet la demande à l'opérateur concerné, MTN Mobile Money ou Airtel Money. Le traitement est asynchrone : LupétoPay renvoie immédiatement une référence, puis communique le statut final lorsque le payeur a répondu sur son téléphone. Une demande répétée avec la même référence marchande ne crée pas de second paiement.

**Quatrième catégorie : remplacer tout le paragraphe.**

> La quatrième catégorie porte sur l'environnement de test et la mise en production. L'environnement Sandbox permet de valider une intégration sans débiter de compte réel. Il s'appuie sur l'environnement de test de l'opérateur et sur une console intégrée au portail, depuis laquelle le Marchand API envoie des requêtes et observe les réponses. Les clés API et les paiements de test sont séparés de ceux de la production. Une fois l'espace de travail conforme, un membre peut demander la mise en production d'une application ; le propriétaire de l'espace accepte ou refuse.

**Cinquième catégorie : remplacer tout le paragraphe.**

> La cinquième catégorie concerne le suivi et la réconciliation. LupétoPay conserve chaque paiement et l'historique de ses changements de statut. Les transactions peuvent être consultées et recherchées selon plusieurs critères. Lorsqu'un opérateur ne communique pas le résultat d'une collecte, la plateforme l'interroge périodiquement et met le statut à jour.

**Sixième catégorie : remplacer tout le paragraphe.**

> La sixième catégorie porte sur les webhooks et les notifications. À la fin d'un paiement, LupétoPay envoie un webhook à l'URL configurée pour l'application marchande. Chaque webhook est signé par un code HMAC-SHA256 calculé avec un secret propre à l'application, ce qui permet au destinataire d'en vérifier l'origine. En cas d'échec, l'envoi est renouvelé jusqu'à cinq fois, après 30 secondes, 2 minutes, 10 minutes, 1 heure et 6 heures. L'historique des envois est conservé. Les membres d'un espace de travail reçoivent aussi des notifications, dont ils peuvent régler la réception.

**Septième catégorie : remplacer tout le paragraphe.**

> La septième catégorie concerne l'administration et la supervision. L'administrateur consulte un tableau de bord et des statistiques transactionnelles, suit les demandes marchandes, gère les opérateurs, les administrateurs et leurs rôles, et consulte le journal des événements.

## 3.2 Besoins techniques (4.1.2)

**Performance.**

> En matière de performance, les objectifs visés sont un temps d'authentification inférieur à 100 millisecondes et un affichage du tableau de bord en moins de 2 secondes. Le système doit pouvoir absorber un volume élevé de paiements et de notifications simultanés.

**Traçabilité.**

> En matière de traçabilité, toute action sensible (connexion, génération ou révocation d'une clé, changement de statut) est enregistrée dans un journal. Les paiements et leur historique sont horodatés et ne sont jamais supprimés. Une clé API qui a servi est révoquée, jamais supprimée.

> **Pour toi :** la règle sur les clés est une décision de conception. Aujourd'hui, le code permet encore de supprimer une clé utilisée.

**Documentation.**

> En matière de documentation, les points d'entrée de l'API doivent être décrits sur le portail développeur, avec une console permettant de tester les appels en Sandbox.

## 3.3 Acteurs (4.2)

**L'Administrateur.**

> L'Administrateur assure la gestion globale de la plateforme. Il traite les demandes marchandes, examine les dossiers de conformité et demande si nécessaire des compléments. Il consulte les comptes marchands, peut les activer ou les suspendre, et peut suspendre un espace de travail. Il supervise l'activité transactionnelle, les opérateurs et le journal des événements.

**Le Marchand API.**

> Le Marchand API est le partenaire inscrit sur la plateforme. Il organise ses activités dans un ou plusieurs espaces de travail. Dans un espace, il déclare des applications marchandes, génère leurs clés API, configure leurs webhooks et suit leurs paiements. Le propriétaire de l'espace est un Marchand API qui a des responsabilités supplémentaires : il effectue la demande marchande, complète le dossier de conformité et décide de la mise en production des applications.

**À ajouter après les trois acteurs principaux.**

> Deux acteurs secondaires complètent cette liste. L'Opérateur Mobile Money est un système externe sollicité par LupétoPay pour exécuter les collectes. Le Temps déclenche la réconciliation périodique des paiements.

## 3.4 Figure 5 : diagramme de contexte

![Figure 5 : Diagramme de contexte statique](figures-memoire/ctx.png)

## 3.5 Cas d'utilisation : nouveau tableau 2

Remplacer « trente-cinq cas d'utilisation » par **« quarante-quatre cas d'utilisation »**.

**Tableau 2 : Récapitulatif des cas d'utilisation par paquetage**

| Paquetage | N° | Cas d'utilisation | Acteur |
|---|---|---|---|
| 1. Partenaires et espaces de travail | UC1.1 | S'inscrire | Marchand API |
| | UC1.2 | Créer un espace de travail | Marchand API |
| | UC1.3 | Gérer les membres | Marchand API |
| | UC1.4 | Répondre à une invitation | Marchand API |
| | UC1.5 | Effectuer une demande marchande | Marchand API |
| | UC1.6 | Compléter le dossier KYC | Marchand API |
| | UC1.7 | Suivre sa demande | Marchand API |
| | UC1.8 | Traiter une demande marchande | Administrateur |
| | UC1.9 | Examiner un dossier KYC | Administrateur |
| | UC1.10 | Définir une politique KYC | Administrateur |
| | UC1.11 | Consulter les comptes marchands | Administrateur |
| | UC1.12 | Gérer le statut d'un compte | Administrateur |
| | UC1.13 | Suspendre un espace de travail | Administrateur |
| 2. Sécurité et authentification | UC2.1 | S'authentifier | Utilisateur, Application Marchande |
| | UC2.2 | Se déconnecter | Utilisateur |
| | UC2.3 | Modifier son mot de passe | Utilisateur |
| | UC2.4 | Réinitialiser son mot de passe | Utilisateur |
| | UC2.5 | Activer la double authentification | Utilisateur |
| | UC2.6 | Générer une clé API | Marchand API |
| | UC2.7 | Consulter les clés API | Marchand API |
| | UC2.8 | Révoquer une clé API | Marchand API |
| | UC2.9 | Configurer les adresses IP autorisées | Marchand API |
| | UC2.10 | Consulter les journaux de sécurité | Administrateur |
| | UC2.11 | Gérer les administrateurs et leurs rôles | Administrateur |
| 3. Applications et passerelle de paiement | UC3.1 | Créer une application marchande | Marchand API |
| | UC3.2 | Gérer une application marchande | Marchand API |
| | UC3.3 | Initier un paiement | Application Marchande |
| | UC3.4 | Consulter le statut d'un paiement | Application Marchande |
| 4. Environnement de test et mise en production | UC4.1 | Tester un paiement en sandbox | Marchand API |
| | UC4.2 | Demander la mise en production | Marchand API |
| | UC4.3 | Décider d'une mise en production | Marchand API (propriétaire) |
| 5. Suivi et réconciliation | UC5.1 | Consulter les transactions | Marchand API, Administrateur |
| | UC5.2 | Rechercher une transaction | Marchand API, Administrateur |
| | UC5.3 | Auditer une transaction | Administrateur |
| | UC5.4 | Réconcilier les paiements | Temps |
| 6. Webhooks et notifications | UC6.1 | Configurer une URL de webhook | Marchand API |
| | UC6.2 | Consulter l'historique des webhooks | Marchand API |
| | UC6.3 | Consulter ses notifications | Marchand API |
| | UC6.4 | Régler ses notifications | Marchand API |
| 7. Administration et supervision | UC7.1 | Consulter le tableau de bord | Marchand API, Administrateur |
| | UC7.2 | Filtrer les données | Marchand API, Administrateur |
| | UC7.3 | Consulter les statistiques transactionnelles | Administrateur |
| | UC7.4 | Gérer les opérateurs | Administrateur |
| | UC7.5 | Consulter le journal des événements | Administrateur |

L'Utilisateur généralise le Marchand API et l'Administrateur.

## 3.6 Relations entre les cas (4.2)

**Inclusion : remplacer la fin du paragraphe, à partir de « Dans LupétoPay ».**

> Dans LupétoPay, l'accès aux fonctions protégées exige une authentification. Ce comportement commun est factorisé dans le cas « S'authentifier », que les autres cas incluent. Pour garder des diagrammes lisibles, cette inclusion est indiquée par une note dans chaque paquetage.

**Extension : remplacer les exemples de la dernière phrase.**

> C'est le cas de « Gérer le statut d'un compte », qui étend « Consulter les comptes marchands », ou de « Rechercher une transaction », qui étend « Consulter les transactions ».

## 3.7 Tableaux 3 à 5 : priorités, risques et itérations

Les valeurs du mémoire sont conservées pour les cas déjà classés. Celles suivies d'un astérisque sont **proposées** pour les nouveaux cas : à valider, puis retirer l'astérisque.

**Tableau 3 : Classification des cas d'utilisation de l'Administrateur**

| N° | Cas d'utilisation | Priorité | Risque | Itération |
|---|---|---|---|---|
| UC1.8 | Traiter une demande marchande | 01 | Élevé | 1 |
| UC1.9 | Examiner un dossier KYC* | 01 | Élevé | 1 |
| UC1.10 | Définir une politique KYC* | 02 | Moyen | 2 |
| UC1.11 | Consulter les comptes marchands | 01 | Faible | 1 |
| UC1.12 | Gérer le statut d'un compte | 01 | Élevé | 1 |
| UC1.13 | Suspendre un espace de travail* | 02 | Élevé | 2 |
| UC2.1 | S'authentifier | 01 | Élevé | 1 |
| UC2.2 | Se déconnecter | 01 | Faible | 1 |
| UC2.3 | Modifier son mot de passe | 01 | Moyen | 1 |
| UC2.4 | Réinitialiser son mot de passe* | 02 | Moyen | 2 |
| UC2.5 | Activer la double authentification* | 02 | Moyen | 2 |
| UC2.10 | Consulter les journaux de sécurité | 02 | Moyen | 2 |
| UC2.11 | Gérer les administrateurs et leurs rôles* | 02 | Élevé | 2 |
| UC5.1 | Consulter les transactions | 01 | Moyen | 1 |
| UC5.2 | Rechercher une transaction | 02 | Faible | 2 |
| UC5.3 | Auditer une transaction | 02 | Moyen | 2 |
| UC7.1 | Consulter le tableau de bord | 02 | Moyen | 2 |
| UC7.2 | Filtrer les données | 03 | Faible | 3 |
| UC7.3 | Consulter les statistiques transactionnelles | 03 | Moyen | 2 |
| UC7.4 | Gérer les opérateurs* | 02 | Élevé | 2 |
| UC7.5 | Consulter le journal des événements* | 02 | Moyen | 2 |

La réconciliation (UC5.4) est déclenchée par le Temps : priorité 02, risque élevé, itération 2, comme dans le mémoire.

**Tableau 4 : Classification des cas d'utilisation du Marchand API**

| N° | Cas d'utilisation | Priorité | Risque | Itération |
|---|---|---|---|---|
| UC1.1 | S'inscrire | 01 | Moyen | 1 |
| UC1.2 | Créer un espace de travail | 01 | Moyen | 1 |
| UC1.3 | Gérer les membres* | 02 | Moyen | 2 |
| UC1.4 | Répondre à une invitation* | 02 | Moyen | 2 |
| UC1.5 | Effectuer une demande marchande | 01 | Élevé | 1 |
| UC1.6 | Compléter le dossier KYC* | 01 | Élevé | 1 |
| UC1.7 | Suivre sa demande | 01 | Faible | 1 |
| UC2.1 | S'authentifier | 01 | Élevé | 1 |
| UC2.2 | Se déconnecter | 01 | Faible | 1 |
| UC2.3 | Modifier son mot de passe | 01 | Moyen | 1 |
| UC2.4 | Réinitialiser son mot de passe* | 02 | Moyen | 2 |
| UC2.5 | Activer la double authentification* | 02 | Moyen | 2 |
| UC2.6 | Générer une clé API | 01 | Élevé | 1 |
| UC2.7 | Consulter les clés API | 01 | Faible | 1 |
| UC2.8 | Révoquer une clé API | 01 | Élevé | 1 |
| UC2.9 | Configurer les adresses IP autorisées | 02 | Moyen | 2 |
| UC3.1 | Créer une application marchande | 01 | Élevé | 1 |
| UC3.2 | Gérer une application marchande | 01 | Élevé | 1 |
| UC4.1 | Tester un paiement en sandbox | 01 | Élevé | 1 |
| UC4.2 | Demander la mise en production* | 02 | Élevé | 2 |
| UC4.3 | Décider d'une mise en production* | 02 | Élevé | 2 |
| UC5.1 | Consulter les transactions | 01 | Moyen | 1 |
| UC5.2 | Rechercher une transaction | 02 | Faible | 2 |
| UC6.1 | Configurer une URL de webhook | 02 | Élevé | 2 |
| UC6.2 | Consulter l'historique des webhooks* | 02 | Faible | 2 |
| UC6.3 | Consulter ses notifications* | 03 | Faible | 3 |
| UC6.4 | Régler ses notifications* | 03 | Faible | 3 |
| UC7.1 | Consulter le tableau de bord* | 02 | Moyen | 2 |
| UC7.2 | Filtrer les données* | 03 | Faible | 3 |

**Tableau 5 : Classification des cas d'utilisation de l'Application Marchande**

| N° | Cas d'utilisation | Priorité | Risque | Itération |
|---|---|---|---|---|
| UC2.1 | S'authentifier | 01 | Élevé | 1 |
| UC3.3 | Initier un paiement | 01 | Élevé | 1 |
| UC3.4 | Consulter le statut d'un paiement | 01 | Moyen | 1 |

## 3.8 Descriptions textuelles : tableaux 6 à 8

Remplacer « deux cas d'utilisation » par « trois cas d'utilisation », et ajouter à la fin de la phrase : « et le cas Traiter une demande marchande, qui conditionne l'accès à la production ».

> **Pour toi :** reporter dans chaque fiche les dates, le responsable et la version qui figurent déjà dans tes tableaux. Le livre les demande (ch. 1, § 3.3, p. 12).

**Tableau 6 : Description textuelle du cas UC2.1 S'authentifier (connexion d'un utilisateur)**

| Rubrique | Contenu |
|---|---|
| Objectif | Permettre à un utilisateur d'accéder à la plateforme de façon sécurisée |
| Acteur principal | Utilisateur (Marchand API ou Administrateur) |
| Précondition | L'utilisateur possède un compte |
| Scénario nominal | 1. L'utilisateur saisit son adresse électronique et son mot de passe. 2. Le système recherche le compte. 3. Le système vérifie que le compte est actif. 4. Le système vérifie le mot de passe. 5. Le système ouvre la session et émet un jeton d'accès. 6. L'utilisateur accède à son espace. |
| Alternative A1 : identifiants incorrects | Commence à l'étape 2 ou 4. Le système affiche « Identifiants incorrects ». Retour à l'étape 1. |
| Alternative A2 : double authentification active | Commence après l'étape 4. Le système demande un code, l'utilisateur le saisit, le système le vérifie. Reprise à l'étape 5. |
| Exception E1 : compte suspendu | Commence à l'étape 3. Le système informe l'utilisateur que son compte est suspendu. Le cas se termine en échec. |
| Postcondition | La session est ouverte et la connexion est journalisée |

**Tableau 7 : Description textuelle du cas UC3.3 Initier un paiement**

| Rubrique | Contenu |
|---|---|
| Objectif | Demander un paiement Mobile Money à un payeur |
| Acteur principal | Application Marchande |
| Acteur secondaire | Opérateur Mobile Money |
| Préconditions | L'application possède une clé API active. En production, son espace de travail est conforme et l'application est en production. |
| Scénario nominal | 1. L'application s'authentifie avec sa clé API et obtient un jeton valable 15 minutes (inclusion de UC2.1). 2. Elle envoie le montant, la devise, le numéro du payeur et sa référence marchande. 3. Le système vérifie la clé, l'application, l'espace de travail et l'adresse IP. 4. Le système valide les données. 5. Le système enregistre le paiement au statut PENDING. 6. Le système transmet la demande de collecte à l'opérateur et passe le paiement au statut PROCESSING. 7. Le système renvoie la référence et le statut à l'application. 8. L'opérateur fait valider le paiement par le payeur et communique le résultat. 9. Le système passe le paiement au statut SUCCESSFUL. 10. Le système envoie un webhook signé à l'application. |
| Alternative A1 : référence déjà utilisée | Commence à l'étape 5. Le système renvoie le paiement existant, sans en créer un second. Le cas se termine. |
| Alternative A2 : résultat non communiqué | Commence à l'étape 8. Le système interroge l'opérateur périodiquement (UC5.4). Reprise à l'étape 9. |
| Exception E1 : accès refusé | Commence à l'étape 3. Le système renvoie une erreur 401 ou 403. Aucun paiement n'est créé. |
| Exception E2 : données invalides | Commence à l'étape 4. Le système renvoie une erreur 400. Aucun paiement n'est créé. |
| Exception E3 : paiement non abouti | Commence à l'étape 8. Le payeur refuse, n'a pas un solde suffisant ou ne répond pas. Le paiement passe à FAILED ou EXPIRED et un webhook est envoyé. |
| Postcondition | Le paiement a un statut final et son historique est conservé |

**Tableau 8 : Description textuelle du cas UC1.8 Traiter une demande marchande**

| Rubrique | Contenu |
|---|---|
| Objectif | Décider si un espace de travail peut accéder à la production |
| Acteur principal | Administrateur |
| Acteur secondaire | Marchand API (propriétaire de l'espace) |
| Précondition | Le Marchand API a effectué une demande marchande, au statut INITIEE |
| Scénario nominal | 1. L'administrateur consulte les demandes. 2. Il ouvre une demande et l'accepte. 3. Le système la passe au statut EN_ATTENTE et ouvre la constitution du dossier KYC. 4. Le Marchand API fournit les réponses et les pièces exigées par la politique KYC. 5. L'administrateur examine chaque exigence et les approuve (extension UC1.9). 6. Le système valide le dossier KYC. 7. L'administrateur valide définitivement la demande. 8. Le système la passe au statut VALIDEE et historise la décision. |
| Alternative A1 : pièce non conforme | Commence à l'étape 5. L'administrateur rejette la pièce avec un commentaire. Retour à l'étape 4. |
| Exception E1 : demande rejetée d'emblée | Commence à l'étape 2. La demande passe à REJETEE. Le cas se termine. |
| Exception E2 : rejet final | Commence à l'étape 7. La demande et le dossier KYC passent au statut rejeté. Le cas se termine. |
| Postcondition | L'espace de travail est éligible à la production, ou la demande est rejetée. **Aucun compte n'est créé** : le Marchand API existe déjà. |

## 3.9 Diagrammes de séquence système (4.3)

Ajouter après le paragraphe d'introduction :

> À ce stade de l'analyse, le système est considéré comme une boîte noire : il est représenté par une seule ligne de vie. Les échanges internes entre microservices sont détaillés au chapitre 5.

![Figure 6 : Diagramme de séquence système : se connecter](figures-memoire/sq1.png)

![Figure 7 : Diagramme de séquence système : initier un paiement](figures-memoire/sq2.png)

![Figure 8 : Diagramme de séquence système : traiter une demande marchande](figures-memoire/sq3.png)

## 3.10 Diagrammes d'activité (4.3)

![Figure 9 : Diagramme d'activité : se connecter](figures-memoire/ac1.png)

![Figure 10 : Diagramme d'activité : initier un paiement](figures-memoire/ac2.png)

![Figure 11 : Diagramme d'activité : vérifier le dossier KYC](figures-memoire/ac3.png)

---

# 4. Chapitre 5 : Conception

**Introduction (5.1) : remplacer « Les sept packages fonctionnels fournis structurent le périmètre de la solution » par :**

> Les sept paquetages structurent le périmètre de la solution.

## 4.1 Paquetage 1 : Partenaires et espaces de travail (5.1.1)

> Ce paquetage couvre l'inscription du Marchand API, la gestion de ses espaces de travail et la conformité. L'inscription ne demande aucune validation. La demande marchande est une démarche distincte : elle concerne un espace de travail et conditionne son accès à la production. L'administrateur la traite en deux temps. Il l'accepte d'abord, ce qui ouvre la constitution du dossier KYC, puis il la valide une fois le dossier conforme. Les pièces exigées sont définies par une politique KYC.

![Figure 12 : Cas d'utilisation, paquetage 1 : Partenaires et espaces de travail](figures-memoire/uc1.png)

## 4.2 Paquetage 2 : Sécurité et authentification (5.1.2)

> Ce paquetage regroupe l'authentification, la gestion du mot de passe, la double authentification, les clés API, les adresses IP autorisées et les journaux de sécurité. Le Marchand API et l'Administrateur héritent des cas de l'Utilisateur. L'Application Marchande s'authentifie avec une clé API, qu'elle échange contre un jeton de courte durée.

![Figure 13 : Cas d'utilisation, paquetage 2 : Sécurité et authentification](figures-memoire/uc2.png)

## 4.3 Paquetage 3 : Applications et passerelle de paiement (5.1.3)

> Le Marchand API crée et gère ses applications marchandes. L'Application Marchande initie des paiements et en consulte le statut. L'opérateur est déterminé par le numéro du payeur ou par le code opérateur transmis dans la demande. L'Opérateur Mobile Money est un acteur secondaire, sollicité pour exécuter la collecte.

![Figure 14 : Cas d'utilisation, paquetage 3 : Applications et passerelle de paiement](figures-memoire/uc3.png)

## 4.4 Paquetage 4 : Environnement de test et mise en production (5.1.4)

> Le Marchand API teste ses paiements en Sandbox depuis la console du portail, avec l'environnement de test de l'opérateur. Quand l'intégration est prête et que l'espace de travail est conforme, un membre demande la mise en production d'une application. La décision appartient au propriétaire de l'espace.

![Figure 15 : Cas d'utilisation, paquetage 4 : Environnement de test et mise en production](figures-memoire/uc4.png)

## 4.5 Paquetage 5 : Suivi et réconciliation (5.1.5)

> Ce paquetage regroupe la consultation, la recherche et l'audit des transactions. La réconciliation est automatique : elle est déclenchée par le temps, et non par un utilisateur. À intervalle régulier, le système interroge l'opérateur au sujet des collectes restées sans réponse et met leur statut à jour.

![Figure 16 : Cas d'utilisation, paquetage 5 : Suivi et réconciliation](figures-memoire/uc5.png)

## 4.6 Paquetage 6 : Webhooks et notifications (5.1.6)

> Le Marchand API configure l'URL de webhook de ses applications et consulte l'historique des envois. Il consulte également les notifications de son espace de travail et en règle la réception. La signature des webhooks et les règles de renvoi sont celles décrites en 4.1.

![Figure 17 : Cas d'utilisation, paquetage 6 : Webhooks et notifications](figures-memoire/uc6.png)

## 4.7 Paquetage 7 : Administration et supervision (5.1.7)

> Ce paquetage est destiné au pilotage de la plateforme. Il regroupe le tableau de bord, le filtrage des données, les statistiques transactionnelles, la gestion des opérateurs et le journal des événements.

![Figure 18 : Cas d'utilisation, paquetage 7 : Administration et supervision](figures-memoire/uc7.png)

## 4.8 Diagramme de classes (5.2)

> Le diagramme de classes présente la structure statique de LupétoPay d'un point de vue conceptuel. Il comprend trente-six classes réparties en sept paquetages : Utilisateurs, Espaces de travail, Conformité, Applications marchandes, Paiements, Opérateurs, Notifications et rapports.

![Figure 19 : Diagramme de classes du système](uml/diagramme-classe-metier.png)

> **Pour toi :** l'insérer sur une page A3 en paysage. En A4, le texte est trop petit. Le fichier net est `docs/uml/diagramme-classe-metier.svg`.

### Description des classes (à numéroter 5.2.1)

> **Utilisateurs.** Utilisateur est une classe abstraite qui porte les données communes : nom, prénom, adresse électronique, mot de passe. Elle est spécialisée en Administrateur et MarchandAPI. Les droits de l'Administrateur sont décrits par les classes RoleAdmin et PermissionAdmin.
>
> **Espaces de travail.** EspaceDeTravail est le cadre dans lequel le Marchand API organise ses activités. MembreEspace décrit l'appartenance d'un Marchand API à un espace, avec son rôle. InvitationEspace permet d'ajouter un membre. RoleClient et PermissionClient précisent ce que chaque membre peut faire.
>
> **Conformité.** ProfilMarchand décrit l'activité déclarée. DemandeMarchande représente la demande d'accès à la production d'un espace de travail ; ses décisions sont conservées dans HistoriqueDemande. DossierKYC réunit les éléments de vérification. PolitiqueKYC et ExigenceKYC définissent ce qui est demandé. SoumissionExigence et DocumentKYC contiennent les réponses et les pièces fournies.
>
> **Applications marchandes.** ApplicationMarchande est le système qui utilise l'API. Elle possède des clés (CleApi), des adresses IP autorisées, des URL de redirection et un secret de webhook. DemandeMiseEnProduction représente la demande de passage en production d'une application, décidée par le propriétaire de l'espace.
>
> **Paiements.** Paiement est la demande formulée par une application marchande. Collecte est son exécution auprès d'un opérateur. HistoriqueStatutPaiement et EvenementCollecte conservent les changements d'état.
>
> **Opérateurs.** Operateur décrit un opérateur Mobile Money. Il communique au moyen d'un connecteur, défini par l'interface ConnecteurOperateur et réalisé par ConnecteurMtnMomo pour MTN. Ajouter un opérateur revient à réaliser cette interface.
>
> **Notifications et rapports.** NotificationEspace et DestinataireNotification concernent les messages adressés aux membres, dont ReglageNotification fixe la réception. LivraisonWebhook représente l'envoi d'un message à une application marchande. Rapport décrit une synthèse de l'activité.

> **Pour toi :** la classe Rapport est dans le diagramme, mais la fonction n'est pas réalisée. Elle est citée dans les perspectives.

### Relations entre les classes (à numéroter 5.2.2)

> Un Marchand API possède zéro ou plusieurs espaces de travail, et chaque espace a un seul propriétaire. Un espace de travail a au moins un membre, car son propriétaire en est toujours le premier : la possession est un sous-ensemble de l'appartenance.
>
> Un Marchand API gère le profil marchand de son espace et effectue la demande marchande, que traite un Administrateur. La demande s'appuie sur un dossier KYC, composé de soumissions qui répondent chacune à une exigence.
>
> Un espace de travail regroupe zéro ou plusieurs applications marchandes. Le Marchand API génère les clés de ses applications. Une clé authentifie les paiements ; lorsqu'elle a servi, elle est révoquée et jamais supprimée, afin de garder la trace du paiement qu'elle a autorisé. La référence marchande est unique pour une application donnée, ce qui évite les doubles paiements.
>
> Un paiement est exécuté par une collecte, traitée par un opérateur. L'opérateur communique au moyen de son connecteur. Le système de paiement ne dépend donc pas d'un opérateur particulier.

## 4.9 Diagramme de séquence de conception (nouveau, à placer en 5.3)

> Le diagramme suivant détaille, à l'intérieur du système, le scénario présenté en boîte noire au chapitre 4. Payment-Service vérifie la clé auprès d'Auth-Service, l'application auprès d'App-Merchant-Service et l'état de l'espace auprès de Workspace-Service. Il demande ensuite la collecte à Operator-Service. Le résultat revient plus tard, sous la forme d'un événement.

![Figure 20 : Diagramme de séquence de conception : initier un paiement](figures-memoire/sq4.png)

## 4.10 Diagramme de communication (5.3)

**Supprimer** la fin du premier paragraphe, de « Pour LupétoPay, un tel diagramme pourrait détailler » jusqu'à « par le modèle ou le code », ainsi que le paragraphe « Objets : Application Marchande, PaiementController… ». Les remplacer par :

> Le diagramme ci-dessous représente l'initiation d'un paiement. L'Application Marchande envoie sa demande à la passerelle (1), qui la transmet à Payment-Service (1.1). Ce dernier vérifie la clé (1.1.1), l'application (1.1.2) et l'espace de travail (1.1.3), puis demande la collecte à Operator-Service (1.1.4), qui sollicite l'opérateur (1.1.4.1). Quand l'opérateur communique le résultat (2), Operator-Service en informe Payment-Service (2.1), qui signale la fin du paiement à Notification-Service (2.1.1). Celui-ci envoie le webhook à l'application (2.1.1.1).

![Figure 21 : Diagramme de communication : initier un paiement](figures-memoire/com.png)

## 4.11 Conception architecturale (5.4)

**Remplacer le premier paragraphe à partir de « Le projet LupétoPay est décrit ».**

> LupétoPay est une API REST d'intégration des paiements Mobile Money, organisée en microservices derrière une passerelle d'API. Cette organisation sépare les responsabilités et permet de faire évoluer chaque service indépendamment.

**5.4.1 Architecture logicielle : remplacer tout le paragraphe.**

> L'architecture repose sur une passerelle d'API, seul point d'entrée des applications clientes, et sur sept microservices : Auth-Service, Workspace-Service, Partner-Service, App-Merchant-Service, Payment-Service, Operator-Service et Notification-Service. Chaque service possède sa propre base de données et n'accède jamais à celle d'un autre. Les services communiquent par HTTP lorsqu'une réponse immédiate est nécessaire, et par des événements transmis par RabbitMQ dans les autres cas.
>
> La gestion des espaces de travail est séparée de l'authentification, car ces deux services répondent à des questions différentes. Auth-Service établit l'identité de l'utilisateur. Workspace-Service indique dans quel espace il travaille, avec quels membres et avec quels droits.

**5.4.2 Diagramme de composants**

![Figure 22 : Diagramme de composants de l'architecture LupétoPay](figures-memoire/comp.png)

**Description des services : remplacer les paragraphes existants.**

> **Auth-Service** gère les comptes, les mots de passe, les sessions, la double authentification, les jetons, les rôles des administrateurs, les clés API et les journaux de sécurité.
>
> **Workspace-Service** gère les espaces de travail, leurs membres, les invitations, ainsi que les rôles et permissions au sein d'un espace.
>
> **Partner-Service** gère les profils marchands, les politiques et dossiers KYC et les demandes marchandes.
>
> **App-Merchant-Service** gère les applications marchandes, leurs URL de redirection et de webhook, leurs adresses IP autorisées, leurs secrets de webhook et les demandes de mise en production.
>
> **Payment-Service** valide les demandes de paiement, enregistre les paiements, demande leur exécution à Operator-Service et tient leur statut à jour. Il garantit qu'une même référence marchande ne crée qu'un seul paiement.
>
> **Operator-Service** regroupe les opérateurs et leurs connecteurs. Il traduit la demande dans le format de l'opérateur, reçoit le résultat et assure la réconciliation. Il est le seul service en relation avec les opérateurs.
>
> **Notification-Service** envoie les courriels et les webhooks signés, renouvelle les envois en cas d'échec et gère les notifications adressées aux membres des espaces de travail, avec leurs réglages.

**5.4.3 Diagramme de déploiement (nouveau)**

> Le diagramme de déploiement montre la répartition de la plateforme sur les équipements. Chaque service s'exécute dans son propre conteneur Docker. Seule la passerelle est accessible depuis l'extérieur. Les services, la base de données et le bus de messages restent sur le réseau interne.

![Figure 23 : Diagramme de déploiement de LupétoPay](figures-memoire/dep.png)

---

# 5. Chapitre 6 : Implémentation

Ajouter le titre **« DEUXIÈME PARTIE : RÉALISATION »** avant ce chapitre.

## 5.1 Environnement logiciel (6.1.1)

| Point | À écrire |
|---|---|
| a. TypeScript | « TypeScript, en version 6.0 pour la plupart des modules et 5.9 pour les autres » |
| b. Node.js | Harmoniser : les conteneurs utilisent Node.js 24. Écrire « Node.js 24 » si c'est aussi la version des deux postes. |
| e. PostgreSQL | « La version 18.2 a été utilisée en développement et la version 17 dans les conteneurs » |
| e. PostgreSQL | Dans la liste des données : « applications marchandes », puis « clés API » séparément |
| g. Frontend | ApexCharts n'est utilisé que dans le portail |
| j. Docker | « plateforme de conteneurisation employée pour exécuter l'ensemble du backend : la passerelle, les microservices, PostgreSQL et RabbitMQ » |

**h. Bibliothèques de sécurité : remplacer la phrase sur les mots de passe.**

> Les mots de passe sont conservés sous forme d'empreintes calculées par bcrypt. Les secrets des clés API sont protégés par Argon2id, fonction lauréate du Password Hashing Competition ; ils ne sont affichés qu'une seule fois, à leur création.

## 5.2 Organisation du code source (6.3.1)

Ajouter à la fin du paragraphe d'introduction :

> La conception prévoit un service dédié aux espaces de travail (Workspace-Service). Dans la version actuelle, ces fonctions sont encore hébergées par auth-service ; leur séparation constitue la prochaine étape de réalisation.

Remplacer l'arborescence par :

```
lupetopay.backend/
  api-gateway/              # point d'entrée unique, routage et sécurité
  services/
    auth-service/           # comptes, sessions, clés API, espaces de travail
    partner-service/        # profils marchands, dossiers KYC, demandes marchandes
    app-merchant-service/   # applications, URL, adresses IP, mise en production
    payment-service/        # paiements
    operator-service/       # opérateurs, connecteurs, collectes
    notification-service/   # courriels, webhooks, notifications des membres
  packages/
    event-bus/              # abstraction de RabbitMQ
    shared/                 # types, erreurs et utilitaires communs
  docker-compose.yml        # passerelle, services, PostgreSQL et RabbitMQ
lupeto.frontend/            # portail des Marchands API (Vue 3)
lupetopay.superadmin/       # console d'administration (Vue 3)
```

## 5.3 Répartition des schémas (6.3.2, tableau 10)

**Tableau 10 : Répartition des schémas de données par microservice**

| Microservice | Portée fonctionnelle | Tables | Énumérations |
|---|---|---|---|
| auth-service | Comptes, sessions, jetons, double authentification, clés API, rôles, espaces de travail, membres, invitations, journaux | 22 | 5 |
| partner-service | Profils marchands, demandes marchandes, dossiers KYC, documents, politiques | 9 | 10 |
| app-merchant-service | Applications, URL de redirection, adresses IP autorisées, secrets de webhook, demandes de mise en production | 6 | 3 |
| payment-service | Paiements et historique des statuts | 2 | 2 |
| operator-service | Opérateurs, collectes et événements de collecte | 3 | 2 |
| notification-service | Messages, modèles, envois, livraisons de webhooks, notifications des membres et réglages | 7 | 3 |

> **Pour toi :** le schéma d'auth-service contient en réalité 25 tables. Trois sont d'anciennes tables de notifications, qui ne sont plus utilisées depuis leur déplacement vers notification-service. Le chiffre de 22 est donc le bon à présenter.

## 5.4 Interfaces (6.4)

- Figure de la documentation de l'API : refaire la capture. L'ancienne indique un jeton d'une heure, alors que la durée est de 15 minutes. Masquer le nom, la photo et l'adresse électronique.
- « Interface d'examen des demandes d'autorisation de production » devient « Interface de traitement des demandes marchandes ».
- « consultation, validation et suspension des comptes » devient « consultation, activation et suspension des comptes ».

**Remplacer le dernier paragraphe de 6.4.**

> L'ensemble de ces interfaces met en œuvre les principaux cas d'utilisation décrits dans les chapitres précédents. Le portail accompagne le Marchand API depuis la création de son espace de travail jusqu'au suivi de ses paiements. La console donne à l'Administrateur les moyens de traiter les demandes marchandes et de superviser la plateforme.

## 5.5 Tests (nouvelle section 6.5)

> **Pour toi :** ne garder que les tests réellement effectués, et remplir la colonne « Résultat » avec ce que vous avez observé. Je n'ai exécuté aucun de ces tests.

> Les tests ont porté sur deux niveaux. Des tests unitaires vérifient le paquet partagé qui gère le bus de messages. Des tests fonctionnels, menés avec Postman et la console Sandbox du portail, vérifient les principaux scénarios décrits au chapitre 4.

**Tableau 11 : Scénarios de test fonctionnels**

| Cas | Scénario | Résultat attendu | Résultat |
|---|---|---|---|
| UC2.1 | Connexion avec un mot de passe incorrect | Message « Identifiants incorrects » | à compléter |
| UC2.1 | Connexion avec la double authentification active | Un code est demandé | à compléter |
| UC3.3 | Paiement en Sandbox avec une clé valide | Référence et statut PROCESSING | à compléter |
| UC3.3 | Même référence marchande envoyée deux fois | Un seul paiement est créé | à compléter |
| UC3.3 | Clé révoquée | Accès refusé | à compléter |
| UC6.1 | Fin d'un paiement | Webhook reçu avec une signature valide | à compléter |
| UC1.8 | Validation d'une demande sans dossier KYC validé | Refus du système | à compléter |

---

# 6. Conclusion générale (à ajouter)

> L'intégration des paiements Mobile Money oblige les développeurs à maîtriser les interfaces propres à chaque opérateur et à suivre des démarches de conformité parfois difficiles pour les porteurs de projets. Ce mémoire avait pour objectif de concevoir et de réaliser LupétoPay, une API REST unifiée qui simplifie cette intégration.
>
> La démarche 2TUP et le langage UML ont permis de passer progressivement des besoins à la conception. L'analyse a identifié quarante-quatre cas d'utilisation, répartis en sept paquetages. La conception a abouti à un modèle de trente-six classes et à une architecture en microservices, dans laquelle chaque service a une responsabilité précise et sa propre base de données.
>
> La plateforme réalisée comprend une passerelle d'API, des microservices, un portail pour les Marchands API et une console d'administration. Elle prend en charge la création d'espaces de travail et d'applications marchandes, la gestion des clés API, l'initiation et le suivi des paiements, l'envoi de webhooks signés et le traitement des dossiers de conformité. L'usage d'une interface commune pour les connecteurs isole le reste du système des particularités de chaque opérateur.
>
> Ce travail nous a permis d'approfondir la modélisation orientée objet, la conception d'architectures distribuées et la sécurisation des échanges dans un domaine sensible.
>
> Plusieurs évolutions sont envisagées : achever la séparation du service des espaces de travail, générer des reçus et des rapports d'activité, exporter les données, gérer les frais de transaction, renforcer la surveillance des performances et étendre les tests automatisés. L'exploitation en production restera soumise aux accords avec les opérateurs et au cadre réglementaire applicable.

> **Pour toi :** à relire et à personnaliser, en particulier l'avant-dernier paragraphe.

# 7. Bibliographie (à ajouter avant la webographie)

> Charroux, B., Osmani, A. et Thierry-Mieg, Y. *UML 2 : pratique de la modélisation*, 2e édition. Pearson Education.
>
> Roques, P. et Vallée, F. *UML 2 en action : de l'analyse des besoins à la conception*. Eyrolles.

> **Pour toi :** ajouter l'année et l'édition d'après les exemplaires utilisés. Ne citer le second que si vous l'avez consulté. Ajouter à la webographie les documentations officielles utilisées : MTN MoMo API, Airtel Money, PostgreSQL, RabbitMQ, Prisma, Vue.js.

# 8. Numérotation des figures

| N° | Figure | N° | Figure |
|---|---|---|---|
| 1 | Diagrammes UML | 19 | Diagramme de classes |
| 2 à 4 | Démarche logicielle, UP, 2TUP | 20 | Séquence de conception |
| 5 | Contexte statique | 21 | Communication |
| 6 à 8 | Séquences système | 22 | Composants |
| 9 à 11 | Activités | 23 | Déploiement |
| 12 à 18 | Cas d'utilisation (sept paquetages) | 24 à 44 | Chapitre 6 (anciennes figures 16 à 36) |

Utiliser les légendes automatiques de Word, puis générer la liste des figures, la liste des tableaux et la table des matières. Ajouter une légende aux tableaux 9 et 10, qui n'en ont pas dans le texte.

---

# 9. Justification des choix de modélisation

À garder pour la soutenance. Livre : Charroux, Osmani, Thierry-Mieg, *UML 2, Pratique de la modélisation*, 2e édition, pages imprimées.

| N° | Choix | Raison | Référence |
|---|---|---|---|
| 1 | Opérateur Mobile Money en acteur secondaire | C'est un système externe en interaction avec LupétoPay | ch. 1, § 3.1, p. 9 |
| 2 | Le Temps déclenche la réconciliation | Aucun utilisateur ne la lance | ch. 1, exercice 8, p. 33 |
| 3 | « S'authentifier » inclus dans les cas protégés | Comportement commun et obligatoire | ch. 1, § 2.3, p. 5 ; exercice 7, p. 28 |
| 4 | Inclusion écrite dans une note | Une dizaine de flèches par diagramme le rendrait illisible | `Hors livre (choix de projet)` |
| 5 | « Rechercher » étend « Consulter » | Comportement facultatif ; la flèche va de l'extension vers le cas étendu | ch. 1, § 2.3, p. 5-7 |
| 6 | « Examiner un dossier KYC » étend « Traiter une demande » | L'examen n'a pas lieu si la demande est rejetée d'emblée | ch. 1, § 2.3, p. 5-7 |
| 7 | Propriétaire, spécialisation du Marchand API | Il fait tout ce que fait le Marchand API, et décide en plus | ch. 1, § 2.4, p. 7-8 |
| 8 | Trait plein seulement entre un acteur et un cas | Corrige le lien entre « S'authentifier » et le cadre du système | ch. 1, § 2.1, p. 3 ; exercice 2, p. 18 |
| 9 | Alternatives et exceptions séparées dans les fiches | L'une revient au scénario nominal, l'autre termine le cas | ch. 1, § 3.3, p. 12 |
| 10 | Une seule ligne de vie pour LupétoPay au chapitre 4 | Le système est une boîte noire pendant l'analyse | ch. 3, exercice 7, p. 118 |
| 11 | Résultat de l'opérateur et webhook en messages asynchrones | L'émetteur n'attend pas la réponse | ch. 3, exercice 3, p. 113 |
| 12 | Gardes entre crochets et exclusives, avec `[else]` | Une seule sortie franchissable par décision | ch. 5, § 3.2, p. 164 |
| 13 | Nœuds de fusion avant les retours | Réunir plusieurs flots alternatifs | ch. 5, § 3.2, p. 164-165 |
| 14 | Couloir de l'opérateur marqué «external» | Il est extérieur au système | ch. 5, p. 167 |
| 15 | Numérotation 1, 1.1, 1.1.1 | Montre l'emboîtement des messages | ch. 3, § 3.1, p. 103 |
| 16 | Interfaces offertes et requises par les services | Un composant se définit par ses interfaces | annexe C, p. 238-239 |
| 17 | Nœuds et artefacts du déploiement | Répartition physique des éléments | annexe D, p. 240-241 |
| 18 | Workspace-Service séparé | Regroupement des classes d'un même domaine et réduction des dépendances | ch. 2, § 2.3, p. 39 ; ch. 6, p. 203-204 |

Le diagramme de classes a son propre tableau de justification : `uml/justification-diagramme-metier.md`.

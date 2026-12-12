import { PROJECTS as EN_PROJECTS } from '../data/projects.js?v=11';
import { PROFESSIONAL_CHAPTERS as EN_CHAPTERS, PROFESSIONAL_INTRO as EN_JOURNEY_INTRO, PROFESSIONAL_NOTE as EN_JOURNEY_NOTE, PROFESSIONAL_TAGLINE as EN_JOURNEY_TAGLINE } from '../data/journey.js?v=4';

const PROJECTS_FR = {
  acquisition: {
    title: 'Acquisition de clients',
    category: 'Revenus et croissance',
    description: 'Un parcours d’acquisition client réutilisable : repérer les bons acheteurs, créer pour chacun une démonstration personnalisée et assurer le suivi jusqu’à la réponse ou la réservation.',
    capabilities: ['Stratégie commerciale', 'Automatisation par l’IA', 'Croissance des revenus'],
    coverAlt: 'Illustration d’un processus d’acquisition de clients, des signaux de ciblage à la démonstration personnalisée et au suivi dans le CRM.',
    overview: {
      whatItIs: [
        'Acquisition de clients est un parcours réutilisable : repérer les bons acheteurs, créer pour chacun une démonstration personnalisée et assurer le suivi jusqu’à la réponse ou la réservation.',
        'Cette version est adaptée aux sous-traitants : la démonstration et le suivi reflètent une offre destinée aux sous-traitants, tandis que les étapes peuvent être adaptées à d’autres offres.',
        'Le système relie le ciblage, la qualification, les démonstrations personnalisées, la prospection et le suivi à la visibilité du pipeline.'
      ],
      challenges: [
        'Les équipes de vente perdent du temps à étudier des prospects qui ne correspondent pas au profil cible.',
        'Les approches génériques empêchent le prospect de voir comment l’offre s’applique à son entreprise.',
        'La prospection et l’enrichissement manuels limitent la capacité de vente.',
        'Les suivis sont irréguliers lorsque les réponses, l’activité autour de la démonstration et les réservations sont dispersées.',
        'Des renseignements clients fragmentés réduisent la visibilité sur le pipeline.',
        'Une campagne ponctuelle est difficile à répéter sans processus défini.'
      ],
      value: [
        'Une meilleure répartition de l’effort commercial vers les prospects qui correspondent.',
        'Des échanges plus pertinents parce que la démonstration reflète l’entreprise du prospect.',
        'Moins de recherche et d’enrichissement répétitifs.',
        'Un suivi qui répond à l’engagement réel plutôt qu’à un rythme fixe.',
        'Un dossier plus clair des réponses, des réservations et de l’état du pipeline.',
        'Un parcours d’acquisition réutilisable et adaptable à d’autres offres.'
      ],
      contribution: {
        lead: 'J’ai travaillé sur la logique de ciblage et sur la couche de démonstration et de suivi : définir qui poursuivre, relier l’engagement dans la démonstration à la prochaine action commerciale et développer une partie du moteur de suivi.',
        blocks: [
          { label: 'Problème', text: 'Les approches génériques empêchaient les prospects de voir comment l’offre s’appliquait à leur entreprise, alors que l’équipe avait besoin de réponses et de réservations pour faire avancer les échanges.' },
          { label: 'Mon rôle', text: 'J’ai défini les segments cibles, les critères de qualification et les règles de suivi servant à prioriser les prospects. J’ai développé une partie du moteur de suivi des démonstrations, notamment la synchronisation de la boîte de réception et la détection des réservations, puis configuré l’interface de démonstration destinée aux sous-traitants.' },
          { label: 'Portée', text: 'J’ai contribué à la stratégie et à la mise en œuvre d’un processus d’acquisition plus large, qui comprenait aussi la recherche, l’enrichissement et la prospection de clients potentiels. Cette version était adaptée aux sous-traitants; le parcours lui-même est réutilisable.' }
        ]
      },
      cta: 'Comprendre le fonctionnement'
    },
    flow: {
      eyebrow: 'Acquisition de clients / Processus d’affaires',
      title: 'Fonctionnement de l’acquisition de clients',
      intro: 'Un parcours d’acquisition réutilisable construit autour d’une démonstration personnalisée. Cette version est adaptée aux sous-traitants; les mêmes étapes peuvent être adaptées à d’autres offres. Après la démonstration, le processus passe à la prospection et au suivi; les réponses et les réservations peuvent survenir pendant la première prise de contact ou lors d’un suivi ultérieur.',
      nodes: [
        { title: 'Définir la cible', visible: 'Cerner le client idéal.', explanation: 'Définir le client idéal selon le secteur, l’emplacement, les caractéristiques de l’entreprise et ses besoins. Cela établit où l’équipe doit concentrer ses efforts. Cette version était adaptée aux sous-traitants, mais l’étape de ciblage peut être adaptée à une autre offre.' },
        { title: 'Trouver et qualifier', visible: 'Repérer, enrichir et prioriser les prospects.', explanation: 'Repérer les entreprises qui correspondent au profil cible, enrichir les dossiers existants avec les décideurs et les renseignements pertinents, puis prioriser les meilleures occasions selon leur adéquation et des signaux comme l’activité de recrutement.' },
        { title: 'Personnaliser la démonstration', visible: 'Montrer l’offre dans son contexte.', explanation: 'Créer un site de démonstration ou une expérience d’IA personnalisés selon l’entreprise du prospect. L’interface de démonstration destinée aux sous-traitants montrait comment le service fonctionnerait dans leur environnement.' },
        { title: 'Prospection et engagement', visible: 'Amorcer une conversation commerciale pertinente.', explanation: 'Utiliser le contexte de l’entreprise pour préparer une prospection personnalisée. Suivre les réponses, l’activité autour de la démonstration et les signaux de réservation afin que la prochaine action repose sur ce que le prospect fait réellement.' },
        { title: 'Relancer si aucune réponse', visible: 'Poursuivre seulement lorsque c’est pertinent.', explanation: 'Poursuivre un suivi approprié en l’absence de réponse. Éviter d’envoyer le même message de nouveau; utiliser l’engagement et le contexte pour décider si et quand relancer.' },
        { title: 'Convertir et améliorer', visible: 'Transformer les réponses et réservations en pipeline.', explanation: 'Acheminer les réponses et les conversations réservées à l’équipe de vente, consigner la prochaine action et garder la visibilité sur le pipeline. Le résultat indique quelles cibles et quels messages valent la peine d’être répétés.' }
      ],
      labels: [{ text: 'En l’absence de réponse' }, { text: 'Réponse ou réservation' }],
      spine: { label: 'Le CRM soutient l’ensemble du processus' },
      hint: 'Faites défiler dans toutes les directions · Survolez une étape ou sélectionnez-la au clavier',
      viewportLabel: 'Processus horizontal d’acquisition de clients',
      scopeNote: 'Vue du processus d’affaires · Un parcours d’acquisition réutilisable, adapté ici aux sous-traitants. Les composantes sous-jacentes peuvent fonctionner dans des processus distincts.'
    }
  },
  h2ops: {
    title: 'H2Ops Dispatch',
    fullTitle: 'H2Ops Dispatch — Répartition des interventions et opérations des sous-traitants',
    category: 'Affaires et opérations',
    description: 'Prend en charge une demande de service, l’associe à un sous-traitant qui s’engage sur le mandat, puis confirme la réservation après l’acceptation du devis par le client.',
    capabilities: ['Coordination de l’offre et de la demande', 'Automatisation des opérations', 'Gestion des services'],
    coverAlt: 'Illustration d’un processus de répartition, de la demande de service à l’offre d’un sous-traitant et à la confirmation du client.',
    overview: {
      whatItIs: [
        'H2Ops Dispatch prend en charge une demande de service, l’associe à un sous-traitant qui s’engage sur le mandat, puis confirme la réservation après l’acceptation du devis par le client.',
        'Le processus va de la prise en charge et de la vérification de la couverture jusqu’à l’engagement du sous-traitant, au devis et à l’approbation du client. Le recrutement et l’intégration des sous-traitants alimentent l’offre disponible.',
        'Il vise à réduire la coordination manuelle et à donner aux opérations une vue plus claire de la demande, de l’offre engagée, des devis et des décisions à prendre.'
      ],
      challenges: [
        'Les demandes sont retardées lorsque la couverture, l’engagement du sous-traitant et le prix sont traités dans des conversations séparées.',
        'Les sous-traitants ont besoin des renseignements de base avant de pouvoir accepter un mandat.',
        'Les devis et les approbations des clients sont difficiles à suivre lorsqu’ils restent dans les messages.',
        'Les opérations n’ont pas une vue unique de la demande, de l’offre engagée et des décisions à prendre.',
        'Les demandes peuvent rester bloquées lorsqu’un sous-traitant refuse ou qu’un client rejette le devis.',
        'La croissance ajoute du travail de coordination plus vite que l’équipe peut l’absorber.'
      ],
      value: [
        'Une demande structurée sur laquelle l’équipe des opérations peut agir.',
        'Un parcours clair de l’attribution à l’engagement du sous-traitant et à l’approbation du client.',
        'Moins de coordination manuelle entre le client, le sous-traitant et les opérations.',
        'Un dossier visible des devis, des confirmations et des exceptions.',
        'Des expériences plus cohérentes pour les clients et les sous-traitants.',
        'Un modèle de prestation de services plus évolutif.'
      ],
      contribution: {
        lead: 'J’ai travaillé à l’entrée de Dispatch : comment une demande arrive dans le système, ce qui est demandé au client, comment la demande est validée et comment le client reçoit une référence. Le système plus large couvrait la préparation de l’offre, l’attribution, l’engagement du sous-traitant, le devis et la confirmation du client.',
        blocks: [
          { label: 'Problème', text: 'Une demande crée une attente, mais la répartition ne peut y répondre que si la couverture, l’engagement du sous-traitant, le prix et l’approbation du client concordent.' },
          { label: 'Mon rôle', text: 'J’ai développé et amélioré le formulaire public : les renseignements transmis à l’équipe de répartition, la validation de la demande et la façon dont le client reçoit une référence de confirmation.' },
          { label: 'Portée', text: 'J’ai travaillé sur le transfert entre la prise en charge et la file d’attente; la couverture, l’engagement du sous-traitant, le devis et la confirmation du client relevaient du système de répartition plus large.' }
        ]
      },
      cta: 'Comprendre le fonctionnement'
    },
    flow: {
      eyebrow: 'H2Ops Dispatch / Processus d’affaires',
      title: 'Fonctionnement de H2Ops Dispatch',
      intro: 'Une demande client passe par l’attribution, l’engagement du sous-traitant et l’acceptation du devis par le client avant que les opérations consignent la réservation. L’offre des sous-traitants alimente l’attribution.',
      nodes: [
        { title: 'Demande du client', visible: 'Soumettre le besoin de service.', explanation: 'Les clients soumettent une demande de service décrivant le travail, l’emplacement et les préférences. Cela crée un point de départ structuré pour l’entreprise, plutôt que des messages ou des appels dispersés.' },
        { title: 'Attribuer l’offre', visible: 'Trouver un sous-traitant prêt à recevoir le mandat.', explanation: 'H2Ops valide la demande, vérifie la couverture du service et repère un sous-traitant prêt à recevoir le travail. Le sous-traitant reçoit les renseignements de base nécessaires pour décider s’il accepte le mandat.' },
        { title: 'Le sous-traitant accepte le mandat', visible: 'Examiner les renseignements de base et s’engager.', explanation: 'Le sous-traitant examine les renseignements de base et accepte le mandat. Il s’engage à réaliser le travail avant que les détails commerciaux soient finalisés.' },
        { title: 'Devis et disponibilité', visible: 'Transmettre le prix, la portée et l’horaire.', explanation: 'Le sous-traitant transmet le devis, le prix, la portée et les disponibilités au client. Le devis transforme le mandat accepté en une offre commerciale claire.' },
        { title: 'Le client accepte le devis', visible: 'Approuver le devis et confirmer.', explanation: 'Le client examine le devis et l’accepte. La réservation est confirmée dès que le client accepte.' },
        { title: 'Opérations', visible: 'Consigner la réservation et gérer les exceptions.', explanation: 'Consigner la réservation confirmée, suivre les exceptions et garder une vue d’ensemble des demandes, des sous-traitants et des décisions à prendre. Les demandes sans attribution, sans acceptation du sous-traitant ou sans approbation du devis reviennent aux opérations pour examen.' },
        { title: 'Recrutement des sous-traitants', visible: 'Trouver des prestataires.', explanation: 'Repérer et recruter des sous-traitants selon les services et les zones géographiques que l’entreprise veut couvrir.' },
        { title: 'Intégration', visible: 'Recueillir services, couverture et disponibilités.', explanation: 'Recueillir les services, la couverture, les disponibilités et les préférences opérationnelles du sous-traitant.' },
        { title: 'Prêt à recevoir du travail', visible: 'Confirmer la capacité réellement disponible.', explanation: 'Distinguer les sous-traitants prêts à recevoir du travail de ceux qui restent des partenaires potentiels. Il s’agit de la capacité réellement disponible, et non de la taille de la base de données.' }
      ],
      labels: [{ text: 'Demande des clients' }, { text: 'Offre des sous-traitants' }],
      spine: { label: 'Les opérations soutiennent l’ensemble du processus' },
      hint: 'Faites défiler dans toutes les directions · Survolez une étape ou sélectionnez-la au clavier',
      viewportLabel: 'Processus horizontal de H2Ops Dispatch',
      scopeNote: 'Vue du processus d’affaires · Il ne s’agit pas d’une intégration en temps réel vérifiée.'
    }
  },
  communications: {
    title: 'Communications clients par IA',
    category: 'Solutions d’IA',
    description: 'Répond aux appels et aux textos, qualifie la demande, réserve ou modifie les rendez-vous et transfère les conversations sensibles ou ambiguës à une personne.',
    capabilities: ['IA conversationnelle', 'Expérience client', 'Automatisation des communications'],
    coverAlt: 'Illustration de parcours distincts pour le traitement des demandes et les communications liées aux rendez-vous.',
    overview: {
      whatItIs: [
        'Communications clients par IA répond aux appels et aux textos, qualifie la demande, réserve ou modifie les rendez-vous et transfère les conversations sensibles ou ambiguës à une personne.',
        'Le système combine la gestion des demandes, des agents vocaux et SMS, les actions liées aux rendez-vous, la réactivation des clients et un parcours de transfert à une personne.',
        'Le transfert à une personne marque la limite du parcours automatisé : les demandes courantes se terminent automatiquement, tandis que tout ce qui exige une vérification d’identité, un jugement de sécurité ou une intervention humaine quitte l’automatisation avec le contexte déjà recueilli.'
      ],
      challenges: [
        'Des appels manqués et des demandes de clients sans réponse.',
        'Des réponses tardives qui font perdre des occasions.',
        'Des échanges répétitifs qui mobilisent le temps du personnel.',
        'Un service client limité en dehors des heures d’ouverture.',
        'Une gestion manuelle des rendez-vous répartie entre plusieurs canaux.',
        'Des bases de données clients sous-utilisées.',
        'Un contexte perdu lorsqu’une conversation passe d’un appel à un texto.',
        'Un parcours automatisé a besoin d’une sortie sécuritaire lorsque l’identité, la sécurité ou le jugement sont en jeu.'
      ],
      value: [
        'Des réponses aux clients plus rapides et cohérentes.',
        'Une couverture vocale et SMS sans hausse proportionnelle des effectifs.',
        'Moins de travail manuel lié aux rendez-vous.',
        'Des échanges plus utiles avec les clients existants.',
        'Un parcours clair de transfert à une personne pour les demandes sensibles ou ambiguës.',
        'Un dossier visible des conversations, des décisions et des transferts.',
        'Un modèle de communication plus évolutif.'
      ],
      contribution: {
        lead: 'J’ai dirigé le projet de bout en bout : définition du tri des demandes et des règles de rendez-vous, développement et mise à l’essai des parcours vocaux et SMS, puis ajout d’un parcours de transfert à une personne pour les demandes sensibles ou ambiguës avant le lancement.',
        blocks: [
          { label: 'Problème', text: 'Des réponses lentes ou irrégulières faisaient perdre des demandes, tandis que les réservations devaient respecter la durée des services et les disponibilités du calendrier. Une conversation pouvait passer d’un appel à un texto, et certaines demandes exigeaient une personne plutôt que l’automatisation.' },
          { label: 'Mon rôle', text: 'J’ai défini les règles de tri et de prise de rendez-vous : comment recueillir, prioriser et acheminer les demandes, et quand une réponse vocale ou par SMS pouvait proposer ou modifier un horaire. J’ai développé et testé les parcours vocaux et SMS, y compris la réservation, le report et l’annulation, puis ajouté un parcours de transfert à une personne pour les demandes nécessitant une vérification d’identité, un jugement de sécurité ou une intervention humaine. J’ai préparé le système pour le lancement.' },
          { label: 'Portée', text: 'Les parcours vocaux, SMS, de réactivation et de transfert à une personne étaient des processus distincts au sein d’un même projet de communication; j’ai pris en charge le projet de l’idée jusqu’à la préparation du lancement.' }
        ]
      },
      cta: 'Comprendre le fonctionnement'
    },
    flow: {
      eyebrow: 'Communications clients par IA / Processus d’affaires',
      title: 'Fonctionnement des communications clients par IA',
      intro: 'Les demandes entrantes et la réactivation des clients convergent vers une étape commune de compréhension, puis se répartissent entre des conversations vocales et SMS. Les demandes courantes se terminent par la prochaine action; les conversations sensibles ou ambiguës sont transférées à une personne.',
      nodes: [
        { title: 'Demandes entrantes', visible: 'Recueillir l’intérêt de nouveaux clients.', explanation: 'Recueillir les appels, textos et messages entrants, y compris la source et les coordonnées. Créer un point de départ structuré plutôt que des conversations dispersées entre plusieurs canaux.' },
        { title: 'Réactivation des clients', visible: 'Reprendre contact avec d’anciens prospects.', explanation: 'Repérer d’anciens clients et des prospects inactifs qui pourraient encore bénéficier des services de l’entreprise. Amorcer des échanges pertinents sans dépendre uniquement de l’acquisition de nouveaux clients.' },
        { title: 'Comprendre la demande', visible: 'Qualifier l’intention, l’urgence et le contexte.', explanation: 'Évaluer la nature, l’urgence et la pertinence de chaque demande. Déterminer si la demande est courante, nécessite une action liée à un rendez-vous ou doit être confiée à une personne.' },
        { title: 'Agent vocal IA', visible: 'Gérer les conversations téléphoniques courantes.', explanation: 'Gérer les appels courants : comprendre la demande, répondre aux questions fréquentes et soutenir les actions liées aux rendez-vous. Garder la conversation dans les limites du parcours automatisé.' },
        { title: 'Agent SMS IA', visible: 'Poursuivre la conversation par texto.', explanation: 'Interpréter les messages des clients, répondre et poursuivre la conversation de façon asynchrone. Appliquer les mêmes règles de tri et de rendez-vous que le parcours vocal.' },
        { title: 'Prochaine action et rendez-vous', visible: 'Répondre, réserver, modifier ou transférer.', explanation: 'Déterminer la prochaine action : répondre, réserver, reporter, annuler, poursuivre la conversation ou transférer à une personne. Les actions liées aux rendez-vous respectent la durée des services et les disponibilités du calendrier.' },
        { title: 'Transfert à une personne', visible: 'Confier les demandes sensibles ou ambiguës à une personne.', explanation: 'Transférer les conversations liées à la sécurité, à l’identité ou ambiguës à une personne, avec le contexte déjà recueilli. Le parcours automatisé s’arrête plutôt que de deviner.' },
        { title: 'CRM et suivi', visible: 'Consigner le résultat et la prochaine action.', explanation: 'Consigner la conversation, le résultat, la prochaine action et l’état du transfert. Garder le suivi et l’historique des communications visibles pour l’équipe.' }
      ],
      labels: [{ text: 'Point d’entrée A' }, { text: 'Point d’entrée B' }, { text: 'Canaux conversationnels parallèles' }],
      spine: { label: 'Le CRM soutient tout le cycle de communication' },
      hint: 'Faites défiler dans toutes les directions · Survolez une étape ou sélectionnez-la au clavier',
      viewportLabel: 'Processus horizontal de communication client par IA',
      scopeNote: 'Vue du processus d’affaires · Les parcours vocaux, SMS, de réactivation et de transfert à une personne sont complémentaires au sein d’un même projet, sans intégration unique vérifiée.'
    }
  },
  knowledge: {
    title: 'B.R.A.I.N.',
    subtitle: 'Because Remembering Anything Is Nightmarish',
    category: 'Solutions d’IA',
    description: 'Un assistant de connaissances d’entreprise qui répond aux questions des employés à partir des documents internes, des procédures et des guides de travail.',
    capabilities: ['Gestion des connaissances', 'Génération augmentée par récupération (RAG)', 'Adoption de l’IA en entreprise'],
    coverAlt: 'Illustration d’une bibliothèque de procédures reliée à un assistant de recherche et à des sources documentaires.',
    overview: {
      whatItIs: [
        'B.R.A.I.N. — Because Remembering Anything Is Nightmarish — est un assistant de connaissances d’entreprise qui répond aux questions des employés à partir des documents internes, des procédures et des guides de travail.',
        'Il organise les procédures opérationnelles normalisées, la documentation et la mémoire organisationnelle dans une structure que l’assistant peut consulter, dans le respect des limites d’accès aux documents.',
        'L’objectif est de rendre les connaissances de l’entreprise plus faciles à trouver, à appliquer et à préserver.'
      ],
      challenges: [
        'Les connaissances de l’entreprise sont dispersées dans plusieurs documents et plateformes.',
        'Le personnel passe trop de temps à chercher de l’information.',
        'Les questions récurrentes monopolisent le temps de la direction.',
        'Les procédures de l’entreprise sont appliquées de façon inégale.',
        'Le départ d’employés entraîne une perte de savoir institutionnel.',
        'L’intégration du personnel prend beaucoup de temps.',
        'Les assistants d’IA génériques manquent de contexte propre à l’entreprise.'
      ],
      value: [
        'Une intelligence organisationnelle centralisée.',
        'Un accès plus rapide aux renseignements pertinents de l’entreprise.',
        'Une application plus cohérente des procédures.',
        'Une moindre dépendance aux connaissances détenues par certaines personnes.',
        'Une formation et une intégration du personnel plus efficaces.',
        'Une assistance par IA adaptée à l’entreprise.',
        'Une meilleure préservation du savoir institutionnel.'
      ],
      contribution: {
        lead: 'J’ai travaillé sur la structure des connaissances et l’expérience de l’assistant, de l’organisation des conseils à la création de l’intégration, du clavardage, des guides de travail et de la mémoire organisationnelle.',
        blocks: [
          { label: 'Problème', text: 'Les connaissances étaient dispersées dans des documents et des plateformes, ce qui ralentissait l’intégration et rendait les réponses courantes dépendantes des personnes disponibles.' },
          { label: 'Mon rôle', text: 'J’ai défini la structure de la bibliothèque opérationnelle et les règles d’accès aux documents de procédures, de décisions et de guides de travail. J’ai mis en œuvre l’intégration et le clavardage de l’assistant, y compris le parcours limité à l’organisation qui récupérait les documents et la mémoire disponibles, puis ajouté les fonctions de guides et de mémoire organisationnelle.' },
          { label: 'Portée', text: 'La bibliothèque opérationnelle et le prototype de récupération sont restés des systèmes distincts; j’ai contribué à leur structure de connaissances et à l’expérience de l’assistant.' }
        ]
      },
      cta: 'Comprendre le fonctionnement'
    },
    flow: {
      eyebrow: 'B.R.A.I.N. / Processus d’affaires',
      title: 'Fonctionnement de B.R.A.I.N.',
      intro: 'Les connaissances organisationnelles sont recueillies, organisées et tenues à jour afin que l’assistant IA puisse retrouver le contexte pertinent et éclairer les décisions. La bibliothèque et le prototype de récupération sont complémentaires.',
      nodes: [
        { title: 'Documentation de l’entreprise', visible: 'Consigner le fonctionnement de l’entreprise.', explanation: 'Recueillir les procédures opérationnelles normalisées, les politiques, les guides de vente et les directives opérationnelles. Transformer la documentation dispersée en une ressource organisationnelle structurée.' },
        { title: 'Mémoire organisationnelle', visible: 'Préserver le savoir et l’expérience de l’entreprise.', explanation: 'Consigner les décisions importantes, les pratiques établies, les stratégies et les leçons apprises. Préserver le précieux savoir institutionnel afin qu’il ne reste pas uniquement dans la mémoire de certains employés ou gestionnaires.' },
        { title: 'Organiser les connaissances', visible: 'Créer une bibliothèque structurée.', explanation: 'Organiser les renseignements de l’entreprise par catégories, services, procédures et guides pertinents. Établir une structure cohérente qui facilite la mise à jour, la recherche et la compréhension de l’information.' },
        { title: 'Tenir les connaissances à jour', visible: 'Garder les renseignements pertinents.', explanation: 'Suivre les changements apportés à la documentation et actualiser les procédures au fil de l’évolution de l’organisation. Distinguer les pratiques en vigueur des renseignements périmés.' },
        { title: 'Questions des employés', visible: 'Poser des questions en langage naturel.', explanation: 'Permettre aux employés de poser des questions sur les procédures, les responsabilités, les pratiques de vente ou les exigences opérationnelles sans devoir chercher manuellement dans plusieurs documents.' },
        { title: 'Retrouver les connaissances pertinentes', visible: 'Trouver les renseignements utiles.', explanation: 'Repérer dans les sources accessibles à l’assistant les passages pertinents à la question de l’employé. La génération augmentée par récupération fournit un contexte propre à l’entreprise au lieu de s’appuyer uniquement sur les connaissances générales d’un modèle d’IA.' },
        { title: 'Assistance d’affaires par IA', visible: 'Fournir des conseils adaptés au contexte.', explanation: 'Générer des réponses fondées sur les renseignements organisationnels récupérés, dans les limites d’accès appropriées. Aider les employés à comprendre les procédures, à trouver des conseils utiles et à suivre les processus de l’entreprise.' },
        { title: 'Décisions éclairées et mise en œuvre', visible: 'Transformer les connaissances en actions concrètes.', explanation: 'Aider les employés à prendre des décisions mieux éclairées, à suivre les procédures établies et à réaliser les tâches courantes avec plus d’autonomie. L’objectif est d’améliorer la cohérence organisationnelle et de réduire le recours à la direction pour les conseils courants.' }
      ],
      labels: [{ text: 'Gestion des connaissances' }, { text: 'Assistance par IA' }, { text: 'Lien conceptuel entre les connaissances' }],
      hint: 'Faites défiler dans toutes les directions · Survolez une étape ou sélectionnez-la au clavier',
      viewportLabel: 'Processus horizontal de gestion des connaissances d’entreprise',
      scopeNote: 'Vue du processus d’affaires · La bibliothèque de connaissances et l’assistant de récupération sont complémentaires; aucune synchronisation automatique n’est vérifiée.'
    }
  },
  safiy: {
    title: 'Safiy-Agent',
    category: 'Produit et innovation',
    description: 'Un assistant de réunion sur Mac qui enregistre, transcrit et organise les conversations localement, puis facilite le suivi.',
    capabilities: ['IA contextuelle', 'Productivité au travail', 'Innovation produit'],
    coverAlt: 'Illustration représentative de Safiy-Agent, un assistant IA contextuel pour le travail, conçu selon une approche locale d’abord.',
    overview: {
      whatItIs: [
        'Safiy-Agent est un assistant de réunion sur Mac qui enregistre, transcrit et organise les conversations localement, puis facilite le suivi.',
        'Il combine intelligence des réunions, recherche de connaissances, assistance en temps réel et actions connectées optionnelles, tout en gardant l’enregistrement et la transcription sur le Mac par défaut.',
        'L’objectif est d’intégrer l’IA au travail professionnel sans faire de la confidentialité une réflexion secondaire.'
      ],
      provenance: 'S’appuie sur le projet libre Meeting Transcriber.',
      challenges: [
        'Des renseignements utiles se perdent après les réunions.',
        'La prise de notes et la préparation de résumés prennent trop de temps.',
        'Il est difficile de retrouver l’information d’anciennes conversations.',
        'Les utilisateurs passent souvent d’une application d’affaires à l’autre.',
        'Les tâches administratives après les réunions sont exécutées manuellement.',
        'Les assistants IA génériques manquent de contexte professionnel pertinent.',
        'Les conversations professionnelles sensibles soulèvent des enjeux de confidentialité.'
      ],
      value: [
        'Une meilleure productivité en réunion.',
        'Des connaissances d’affaires mieux conservées et plus accessibles.',
        'Moins de tâches administratives après les réunions.',
        'Des conversations professionnelles mieux éclairées.',
        'Une continuité accrue entre les discussions et les actions d’affaires.',
        'Moins de changements d’application.',
        'Un meilleur contrôle des renseignements sensibles.'
      ],
      contribution: {
        lead: 'J’ai travaillé sur la gestion des connaissances et les versions de Safiy-Agent, en m’appuyant sur le projet libre Meeting Transcriber.',
        blocks: [
          { label: 'Problème', text: 'Le contexte des réunions se perd facilement, mais le téléversement des enregistrements peut créer des obstacles liés à la confidentialité et à l’adoption.' },
          { label: 'Mon rôle', text: 'J’ai ajouté l’importation dans Knowledge Bank, amélioré l’indexation de la recherche et préparé les versions bêta.' },
          { label: 'Portée', text: 'J’ai contribué à une approche locale d’abord : enregistrement et transcription sur Mac par défaut, avec les services connectés comme choix explicites. L’assistant plus large, les actions connectées et les tâches suggérées dépassent les fonctions que j’ai développées.' }
        ]
      },
      cta: 'Comprendre le fonctionnement'
    },
    flow: {
      eyebrow: 'Safiy-Agent / Intelligence continue',
      title: 'Fonctionnement de Safiy-Agent',
      intro: 'Les conversations et les connaissances connectées fournissent un contexte à l’assistant, qui soutient l’aide en temps réel et les actions d’affaires. Les connaissances conservées enrichissent le contexte futur et alimentent l’intelligence continue.',
      nodes: [
        { title: 'Saisir les conversations', visible: 'Consigner les discussions professionnelles.', explanation: 'Enregistrer et transcrire les conversations professionnelles lors de réunions virtuelles ou en personne. Transformer la parole en contenu consultable qui peut être révisé et réutilisé après la conversation.' },
        { title: 'Relier les connaissances', visible: 'Rassembler les renseignements pertinents.', explanation: 'Organiser les documents, les références, les conversations précédentes et les renseignements propres aux projets dans Knowledge Banks et Workspaces. Donner à l’assistant IA accès au contexte professionnel pertinent au lieu de s’appuyer uniquement sur des connaissances générales.' },
        { title: 'Comprendre le contexte', visible: 'Repérer l’information pertinente au travail.', explanation: 'Utiliser le contenu des conversations, l’historique des réunions et les connaissances accessibles pour situer l’activité en cours de l’utilisateur. Retrouver les renseignements pertinents pour offrir une aide plus utile.' },
        { title: 'Assistant IA contextuel', visible: 'Mettre l’intelligence au service du travail.', explanation: 'Combiner le contexte professionnel accessible aux capacités de l’IA pour aider les utilisateurs à comprendre l’information, explorer des idées, répondre à leurs questions et repérer les prochaines étapes possibles. Réduire le besoin de répéter le même contexte d’affaires à un assistant IA.' },
        { title: 'Assistance en temps réel', visible: 'Soutenir les échanges pendant qu’ils ont lieu.', explanation: 'Fournir des suggestions contextuelles, des réponses pertinentes, des conseils de préparation et des recommandations d’action pendant les conversations professionnelles. Aider les utilisateurs à rester concentrés et bien informés sans passer constamment d’une application à l’autre.' },
        { title: 'Exécuter des actions d’affaires', visible: 'Transformer les discussions en actions concrètes.', explanation: 'Soutenir les actions dans des applications connectées comme Gmail, Google Agenda, Google Docs, Sheets et Drive. Transformer les discussions de réunion en tâches concrètes, documents, brouillons de courriel et activités planifiées, selon les intégrations disponibles et les autorisations accordées.' },
        { title: 'Préserver les connaissances professionnelles', visible: 'Conserver le contexte professionnel utile.', explanation: 'Organiser les transcriptions, l’historique des conversations et les renseignements connexes dans des espaces de travail accessibles. Permettre aux utilisateurs de retrouver les discussions antérieures et les connaissances pertinentes sans devoir reconstituer manuellement les événements passés.' },
        { title: 'Intelligence continue', visible: 'Transmettre les connaissances au travail futur.', explanation: 'Rendre les connaissances professionnelles accumulées accessibles aux conversations, aux questions et aux activités à venir. Assurer une continuité entre les échanges passés et le travail actuel, tout en laissant à l’utilisateur le contrôle des renseignements conservés.' }
      ],
      labels: [{ text: 'Sources de contexte' }, { text: 'Assistance et actions' }, { text: 'Assistant IA contextuel' }, { text: 'Contexte continu' }],
      hint: 'Faites défiler dans toutes les directions · Survolez une étape ou sélectionnez-la au clavier',
      viewportLabel: 'Processus d’intelligence continue de Safiy-Agent',
      scopeNote: 'Concept de produit · S’appuie sur le projet libre Meeting Transcriber · Approche locale d’abord; les services connectés facultatifs peuvent traiter des données à l’externe.'
    }
  }
};

const JOURNEY_FR = {
  tagline: 'Des clients aux systèmes qui rendent leur expérience possible.',
  note: 'Six chapitres thématiques; certaines périodes se chevauchent parce que le travail, les études et le développement de produits ont avancé en parallèle.',
  intro: [
    'Mon parcours m’a fait passer des clients au commerce, puis aux systèmes. Le fil conducteur est un regard qui s’élargit : d’une vente aux systèmes qui permettent de la répéter, du rendement d’une équipe aux incitatifs et aux technologies qui le façonnent.',
    'Chaque étape a changé ce que je pouvais voir et la façon dont je pouvais contribuer. Aujourd’hui, je travaille à la croisée du jugement commercial, de la stratégie d’entreprise et de l’IA appliquée.'
  ],
  chapters: [
    {
      label: 'Débuts', title: 'Mes débuts sur le marché du travail',
      paragraphs: [
        'H&M a été ma première véritable leçon sur les liens de cause à effet en commerce. Dans un magasin achalandé, on voit tout de suite si quelqu’un a compris le client : le produit présenté, la question posée et la raison de son retour.',
        'J’y ai appris à comprendre les gens, à composer avec la pression et à prendre la responsabilité d’une expérience que je ne contrôlais pas. Le travail n’était pas stratégique, mais il m’a montré où la stratégie doit finir par faire ses preuves : dans la décision du client.'
      ],
      roles: [{ role: 'Conseiller aux ventes · Ottawa' }],
      detailsTitle: 'En bref', details: ['Premier emploi dans le commerce de détail', 'Service à la clientèle et opérations en magasin', 'Études secondaires terminées en 2023'],
      capabilitiesLabel: 'Compétences clés', capabilities: ['Service à la clientèle', 'Communication', 'Fiabilité', 'Adaptabilité', 'Connaissance des produits'],
      direction: 'Le commerce de détail m’a appris que le rendement se construit par de petites interactions répétées. J’ai voulu comprendre comment transformer une bonne conversation en résultat reproductible — ce qui m’a mené vers l’accompagnement.'
    },
    {
      label: 'Vente et leadership', title: 'Découvrir la vente et le leadership',
      roles: [{ role: 'Coach en vente · Ottawa' }],
      paragraphs: [
        'Comme coach en vente, je n’étais plus évalué uniquement selon mes propres résultats. Je devais expliquer ce qu’était un bon rendement, comprendre les difficultés de chacun et proposer des façons concrètes de progresser.',
        'J’ai créé du matériel de formation, animé des ateliers pour plus de dix collègues et tenu des rencontres hebdomadaires sur les objectifs et les progrès. Les ventes de l’équipe ont augmenté de 15 % pendant cette période. Le résultat comptait, mais la leçon la plus utile était que le rendement dépend aussi du système autour de chaque personne : la clarté, les commentaires, les incitatifs et le soutien.'
      ],
      milestonesTitle: 'Résultats de leadership',
      milestones: [{ label: 'collègues formés' }, { label: 'hausse des ventes de l’équipe' }],
      detailsTitle: 'Accompagnement', details: ['Matériel de formation en vente', 'Ateliers pour plus de 10 collègues', 'Rencontres hebdomadaires sur les objectifs et les progrès'],
      capabilitiesLabel: 'Compétences clés', capabilities: ['Accompagnement', 'Formation en vente', 'Développement d’équipe', 'Suivi du rendement', 'Relations avec la clientèle'],
      direction: 'L’accompagnement m’a montré que les résultats se multiplient grâce aux autres. Il m’a aussi fait voir les limites de l’influence exercée dans un seul magasin, ce qui m’a poussé vers des rôles commerciaux offrant une perspective plus large.'
    },
    {
      label: 'Commerce', title: 'Développer mon expérience commerciale',
      roles: [
        { role: 'Représentant du développement des affaires · Ottawa' },
        { role: 'Associé aux ventes · Ottawa' }
      ],
      paragraphs: [
        'À MPN Capital Markets, j’ai appris à créer une conversation commerciale à partir de rien : étudier le marché, qualifier un prospect, trouver une raison de le contacter et obtenir une réponse. J’ai terminé avec le plus grand nombre de prospects qualifiés en deux semaines.',
        'Chez Browns, la rétroaction était plus rapide et personnelle. J’y ai réalisé plus de 400 000 $ en ventes individuelles en moins d’un an, en tenant compte du budget, des goûts et de l’intention du client — et en étant assez direct pour l’aider à décider. Le produit comptait; comprendre la personne comptait davantage.',
        'Ces deux rôles m’ont fait passer de la vente d’un produit à l’étude du processus d’acquisition qui l’entoure : comment l’intérêt devient une conversation, la conversation une relation de confiance, puis la confiance des revenus.'
      ],
      milestonesTitle: 'Résultats commerciaux',
      milestones: [{ label: 'ventes individuelles chez Browns' }, { value: 'Le plus élevé', label: 'prospects qualifiés chez MPN en deux semaines' }],
      detailsTitle: 'Priorités commerciales', details: ['Vente-conseil', 'Prospection et étude de marché', 'Relations clients et fidélisation'],
      capabilitiesLabel: 'Compétences clés', capabilities: ['Vente-conseil', 'Prospection', 'Étude de marché', 'Négociation', 'Relations clients', 'Jugement commercial'],
      direction: 'Le système autour de la vente m’intéressait de plus en plus, davantage que la transaction elle-même. Ce changement m’a amené à étudier comment les incitatifs, l’information et la technologie façonnent les résultats commerciaux.'
    },
    {
      label: 'Études', title: 'Élargir ma perspective', period: '2023–aujourd’hui',
      paragraphs: [
        'À l’Université d’Ottawa, j’étudie les sciences politiques et l’économie tout en travaillant. J’ai choisi ces disciplines parce qu’elles expliquent des forces qu’on ne voit pas sur un plancher de vente : le comportement des institutions, l’influence des incitatifs sur les groupes et les arbitrages entre les biens collectifs.',
        'Mes études m’ont appris à remettre en question les hypothèses, à structurer les problèmes ambigus et à défendre un point de vue fondé sur des faits. Elles m’ont donné les mots pour exprimer les questions stratégiques que je posais déjà au travail.'
      ],
      milestonesTitle: 'Parcours universitaire',
      roles: [
        { org: 'Université d’Ottawa', role: 'Baccalauréat en sciences sociales · double majeure en sciences politiques et économie', period: '2023–aujourd’hui · diplomation prévue en 2028' },
        { org: 'Longfields-Davidson Heights Secondary School', role: 'Diplôme d’études secondaires · Ottawa', period: '2023' }
      ],
      milestones: [{ label: 'diplôme prévu' }, { value: 'Double majeure', label: 'sciences politiques et économie' }],
      detailsTitle: 'Formation universitaire', details: ['Université d’Ottawa', 'Sciences politiques et économie', 'Recherche, analyse et stratégie'],
      capabilitiesLabel: 'Compétences clés', capabilities: ['Recherche', 'Esprit critique', 'Raisonnement économique', 'Pensée systémique', 'Communication écrite', 'Stratégie'],
      direction: 'Ces études ont relié le monde commercial aux questions institutionnelles et stratégiques qui le sous-tendent. J’ai cessé de voir une entreprise comme un ensemble de fonctions pour la voir comme un ensemble de choix.'
    },
    {
      label: 'Affaires et technologie', title: 'Explorer les affaires et la technologie', period: '2025–aujourd’hui',
      paragraphs: [
        'La question suivante était concrète : comment mieux concevoir les tâches répétitives d’une entreprise? J’ai commencé par expérimenter avec des agents d’IA et des processus automatisés, avant de les transformer en produits.',
        'Mes expériences chez H2Ops, Safiy-Agent et dans des projets indépendants m’ont appris à évaluer une technologie selon son adéquation opérationnelle, son adoption et la protection des renseignements — pas selon sa nouveauté. J’ai appris à passer d’un problème d’affaires à la conception d’un processus, puis à sa mise en œuvre, et à reconnaître les tâches qu’il ne faut pas automatiser.'
      ],
      roles: [
        { role: 'Cofondateur', period: 'Été 2025–aujourd’hui' },
        { role: 'Développement produit et versions', period: '2026–aujourd’hui' },
        { org: 'Projets de produits indépendants', role: 'Projets d’IA et d’automatisation', period: '2025–aujourd’hui' }
      ],
      milestonesTitle: 'Produit et opérations',
      milestones: [{ value: 'Cofondateur', label: 'H2Ops' }, { value: 'Bêta', label: 'Préparation des versions de Safiy-Agent' }, { value: 'IA appliquée', label: 'Agents et automatisation' }],
      detailsTitle: 'Affaires et technologie', details: ['Agents d’IA et automatisation', 'Systèmes et opérations d’affaires', 'Stratégie produit et lancement'],
      capabilitiesLabel: 'Compétences clés', capabilities: ['IA appliquée', 'Conception de processus', 'Automatisation', 'Stratégie produit', 'Pensée systémique', 'Aisance technique', 'Confidentialité et jugement opérationnel'],
      direction: 'La technologie est devenue une façon d’agir sur les problèmes commerciaux, et non une identité distincte. Elle a ajouté une troisième perspective — ce qui peut réellement être adopté et maintenu — aux perspectives commerciale et stratégique.'
    },
    {
      label: 'Orientation', title: 'La suite de mon parcours', period: 'Aujourd’hui → prochaine étape',
      paragraphs: [
        'Le fil conducteur de ces étapes est un changement d’échelle : d’un client à une équipe, d’une équipe à un marché, puis d’un marché aux systèmes et aux incitatifs qui le façonnent. Chaque étape m’a permis de contribuer à un niveau différent de l’entreprise.',
        'La prochaine étape est le conseil : aider les organisations à repérer où la stratégie, les opérations et l’IA appliquée peuvent créer une valeur réelle, puis accompagner la mise en œuvre pour que le changement fonctionne.',
        'À plus long terme, je souhaite diriger et posséder mes propres entreprises — non pas pour le titre, mais parce que les décisions qui m’intéressent le plus sont celles qui donnent le cap à tous les autres.'
      ],
      interestsTitle: 'Domaines d’intérêt', interests: ['Conseil en gestion', 'Conseil en IA', 'Stratégie d’entreprise', 'Entrepreneuriat', 'Leadership d’entreprise'],
      ambitionsTitle: 'Objectifs à long terme', ambitions: ['Posséder et diriger une entreprise', 'Définir l’orientation d’une organisation', 'Croissance durable'],
      capabilitiesLabel: 'Compétences à développer', capabilities: ['Conseil', 'Structuration de problèmes', 'Jugement opérationnel', 'Mise en œuvre', 'Leadership d’équipe'],
      direction: 'Mettre à profit ma compréhension du commerce, de la stratégie et de la technologie pour aider les organisations à prendre de meilleures décisions — et, à terme, les diriger.'
    }
  ]
};

function merge(base, patch) {
  if (patch == null) return base;
  if (Array.isArray(base)) return base.map((value, index) => merge(value, patch[index]));
  if (base && typeof base === 'object') {
    const result = { ...base };
    for (const [key, value] of Object.entries(patch || {})) result[key] = merge(base[key], value);
    return result;
  }
  return patch;
}

export function localizedProjects(locale = 'en') {
  if (locale !== 'fr') return EN_PROJECTS;
  return EN_PROJECTS.map(project => merge(project, PROJECTS_FR[project.id]));
}

export function localizedJourney(locale = 'en') {
  if (locale !== 'fr') return { tagline: EN_JOURNEY_TAGLINE, note: EN_JOURNEY_NOTE, intro: EN_JOURNEY_INTRO, chapters: EN_CHAPTERS };
  return {
    tagline: JOURNEY_FR.tagline,
    note: JOURNEY_FR.note,
    intro: JOURNEY_FR.intro,
    chapters: EN_CHAPTERS.map((chapter, index) => merge(chapter, JOURNEY_FR.chapters[index]))
  };
}

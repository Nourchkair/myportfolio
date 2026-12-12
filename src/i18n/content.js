import { PROJECTS as EN_PROJECTS } from '../data/projects.js?v=7';
import { PROFESSIONAL_CHAPTERS as EN_CHAPTERS, PROFESSIONAL_INTRO as EN_JOURNEY_INTRO, PROFESSIONAL_NOTE as EN_JOURNEY_NOTE, PROFESSIONAL_TAGLINE as EN_JOURNEY_TAGLINE } from '../data/journey.js?v=4';

const PROJECTS_FR = {
  acquisition: {
    title: 'Acquisition de clients',
    category: 'Revenus et croissance',
    description: 'Veille commerciale et automatisation de l’acquisition de clients par l’IA.',
    capabilities: ['Stratégie commerciale', 'Automatisation par l’IA', 'Croissance des revenus'],
    coverAlt: 'Illustration d’un processus d’acquisition de clients, des signaux de ciblage à la démonstration personnalisée et au suivi dans le CRM.',
    overview: {
      whatItIs: 'Un système d’acquisition de clients assisté par l’IA qui combine étude de marché, renseignements sur les prospects, démonstrations personnalisées, prospection intelligente et suivis automatisés afin d’aider les entreprises à repérer et à mobiliser plus efficacement des clients potentiels.',
      challenges: [
        'Les équipes de vente perdent du temps à étudier des prospects peu pertinents.',
        'Les approches génériques communiquent difficilement une valeur adaptée.',
        'La prospection manuelle limite la capacité de vente.',
        'Des suivis irréguliers font manquer des occasions.',
        'Des renseignements clients dispersés réduisent la visibilité sur le pipeline.'
      ],
      value: [
        'Une meilleure répartition des ressources commerciales.',
        'Des échanges plus pertinents et personnalisés avec les clients.',
        'Moins de tâches répétitives de prospection.',
        'Un suivi et une gestion des occasions plus cohérents.',
        'Un processus d’acquisition de clients plus évolutif.'
      ],
      contribution: {
        lead: 'J’ai travaillé sur la logique commerciale et sur les démonstrations et suivis, de la définition des cibles jusqu’au lien entre l’engagement dans une démonstration et la prochaine action commerciale.',
        blocks: [
          { label: 'Problème', text: 'Les approches génériques empêchaient les prospects de voir comment l’offre s’appliquait à leur entreprise, alors que l’équipe avait besoin de réponses et de réservations pour faire avancer les échanges.' },
          { label: 'Mon rôle', text: 'J’ai défini les segments cibles, les critères de qualification et les règles de suivi servant à prioriser les prospects. J’ai développé une partie du moteur de suivi des démonstrations H2Ops, notamment la synchronisation de la boîte de réception et la détection des réservations, puis configuré l’interface de démonstration destinée aux sous-traitants.' },
          { label: 'Portée', text: 'J’ai contribué à la stratégie et à la mise en œuvre d’un processus d’acquisition H2Ops plus large, qui comprenait aussi la recherche, l’enrichissement et la prospection de clients potentiels.' }
        ]
      },
      cta: 'Comprendre le fonctionnement'
    },
    flow: {
      eyebrow: 'Acquisition de clients / Processus d’affaires',
      title: 'Fonctionnement de l’acquisition de clients',
      intro: 'Un processus commercial intégré, de la définition des cibles à la visibilité sur le pipeline. Les réponses et les réservations peuvent survenir pendant la première prise de contact ou lors d’un suivi ultérieur.',
      nodes: [
        { title: 'Définir le client cible', visible: 'Cerner le client idéal.', explanation: 'Définir le client idéal selon le secteur, l’emplacement, les caractéristiques de l’entreprise et ses besoins. L’équipe de vente peut ainsi concentrer ses ressources aux bons endroits.' },
        { title: 'Trouver de nouveaux prospects', visible: 'Repérer des acheteurs potentiels.', explanation: 'Repérer les entreprises correspondant au profil du client cible et créer une liste structurée d’occasions commerciales, sans dépendre uniquement de recherches manuelles.' },
        { title: 'Enrichir les données des prospects', visible: 'Déterminer qui contacter.', explanation: 'Enrichir les dossiers d’entreprise en repérant les décideurs, leurs coordonnées et les renseignements commerciaux pertinents, tout en réduisant les dossiers incomplets ou en double.' },
        { title: 'Prioriser les occasions', visible: 'Miser sur les prospects prometteurs.', explanation: 'Évaluer les prospects selon le profil cible et les signaux commerciaux disponibles, comme les activités de recrutement pertinentes, afin de déterminer quelles occasions méritent le plus d’attention.' },
        { title: 'Démonstrations propulsées par l’IA', visible: 'Illustrer une valeur adaptée à l’entreprise.', explanation: 'Créer des sites de démonstration et des expériences d’IA personnalisés selon l’entreprise du prospect, pour lui montrer comment la solution proposée pourrait s’intégrer à son environnement.' },
        { title: 'Prospection intelligente', visible: 'Rédiger des messages commerciaux pertinents.', explanation: 'Utiliser les renseignements sur l’entreprise et le contexte du prospect pour préparer des messages personnalisés qui communiquent une valeur pertinente plutôt que des arguments de vente génériques.' },
        { title: 'Suivi et accompagnement', visible: 'Adapter les échanges à l’engagement du client.', explanation: 'Adapter les communications ultérieures selon l’activité liée à la démonstration, l’engagement et les réponses. Éviter les suivis inutiles lorsqu’un prospect répond ou réserve un rendez-vous.' },
        { title: 'Réponses et réservations', visible: 'Repérer les occasions commerciales.', explanation: 'Repérer les réponses et les rendez-vous planifiés afin de transmettre les échanges prometteurs à l’équipe commerciale et de consigner la prochaine action appropriée.' },
        { title: 'CRM et gestion du pipeline', visible: 'Garder une vue claire des ventes.', explanation: 'Centraliser les renseignements sur les prospects, l’historique des échanges, l’engagement et l’état des occasions. L’équipe de vente voit plus clairement où en sont les prospects et ce qui demande son attention.' }
      ],
      connections: [
        null, null, null, null, null, null,
        { label: 'En l’absence de réponse' },
        null,
        { label: 'Réponse ou réservation' }
      ],
      labels: [{ text: 'En l’absence de réponse' }, { text: 'Réponse ou réservation' }],
      spine: { label: 'Le CRM soutient l’ensemble du processus' },
      hint: 'Faites défiler dans toutes les directions · Survolez une étape ou sélectionnez-la au clavier',
      viewportLabel: 'Processus horizontal d’acquisition de clients',
      scopeNote: 'Vue du processus d’affaires · Les composantes sous-jacentes peuvent fonctionner dans des processus distincts.'
    }
  },
  h2ops: {
    title: 'Répartition des interventions',
    fullTitle: 'Répartition des interventions et opérations des sous-traitants',
    category: 'Affaires et opérations',
    description: 'Une plateforme d’opérations de service qui relie la demande des clients à l’offre des sous-traitants grâce à la coordination, aux communications et à la gestion des réservations.',
    capabilities: ['Coordination de l’offre et de la demande', 'Automatisation des opérations', 'Gestion des services'],
    coverAlt: 'Illustration d’un processus de répartition, de la demande de service à l’offre d’un sous-traitant et à la confirmation du client.',
    overview: {
      whatItIs: [
        'Une plateforme d’opérations de service conçue pour les entreprises qui mettent en relation des clients et des prestataires indépendants.',
        'Le système réunit la prise en charge des clients, le recrutement et l’intégration des sous-traitants, la couverture des services, l’attribution des mandats, les communications et la confirmation des réservations dans un processus opérationnel coordonné.',
        'L’objectif est d’aider les entreprises à gérer les deux côtés d’un marché de services, tout en réduisant la coordination manuelle et en améliorant la visibilité opérationnelle.'
      ],
      challenges: [
        'La coordination manuelle entre clients et sous-traitants prend beaucoup de temps.',
        'Il est difficile de repérer des prestataires compétents et disponibles.',
        'Les communications sont dispersées et les suivis irréguliers.',
        'La préparation des sous-traitants et la couverture des services sont peu visibles.',
        'Les demandes des clients sont retardées ou restent sans réponse.',
        'Il est difficile de faire croître les opérations sans alourdir le travail administratif.'
      ],
      value: [
        'Une coordination plus efficace de l’offre et de la demande.',
        'Une réduction de la charge administrative et opérationnelle.',
        'Une meilleure utilisation du réseau de sous-traitants.',
        'Une meilleure visibilité sur les demandes de service et leur progression.',
        'Des expériences plus cohérentes pour les clients et les sous-traitants.',
        'Un modèle de prestation de services plus évolutif.'
      ],
      contribution: {
        lead: 'J’ai travaillé à l’entrée du processus de répartition : comment une demande de service arrive dans le système et comment le client reçoit une référence.',
        blocks: [
          { label: 'Problème', text: 'Une demande crée une attente, mais la répartition ne peut y répondre que si la couverture, la préparation des sous-traitants et leurs disponibilités concordent.' },
          { label: 'Mon rôle', text: 'J’ai développé et amélioré le formulaire public : les renseignements transmis à l’équipe de répartition, la validation de la demande et la façon dont le client reçoit une référence de confirmation.' },
          { label: 'Portée', text: 'J’ai travaillé sur le transfert entre la prise en charge et la file d’attente; la couverture, l’activation des sous-traitants et les offres et confirmations relevaient du système de répartition plus large.' }
        ]
      },
      cta: 'Comprendre le fonctionnement'
    },
    flow: {
      eyebrow: 'Répartition des interventions / Processus d’affaires',
      title: 'Fonctionnement de la répartition des interventions',
      intro: 'La demande des clients et l’offre des sous-traitants se rejoignent lors de l’attribution, puis passent à la communication et à la réservation. Un parcours secondaire permet de gérer les exceptions.',
      nodes: [
        { title: 'Demande du client', visible: 'Comprendre les besoins du client.', explanation: 'Les clients soumettent une demande de service décrivant le travail requis, leur emplacement et leurs préférences. On obtient ainsi un point de départ structuré plutôt que des messages ou des appels dispersés.' },
        { title: 'Évaluer les exigences', visible: 'Comprendre les exigences du mandat.', explanation: 'Transformer la demande du client en renseignements exploitables, notamment le type de service, la portée du travail, l’emplacement et les contraintes d’horaire. L’entreprise peut alors déterminer le type de sous-traitant requis.' },
        { title: 'Vérifier la couverture du service', visible: 'Déterminer si la demande peut être prise en charge.', explanation: 'Évaluer si l’entreprise offre une couverture de service adaptée à l’emplacement et aux besoins du client. Les demandes hors zone peuvent révéler des possibilités de recrutement et d’expansion future.' },
        { title: 'Recruter des sous-traitants', visible: 'Élargir le réseau de prestataires.', explanation: 'Repérer et recruter des sous-traitants selon les services et les marchés géographiques visés par l’entreprise. Le recrutement peut ainsi suivre la demande réelle ou prévue des clients.' },
        { title: 'Intégrer les sous-traitants', visible: 'Comprendre les compétences de chaque sous-traitant.', explanation: 'Recueillir les renseignements pertinents sur chaque sous-traitant, dont les services offerts, la zone desservie, les disponibilités et les préférences opérationnelles. Des profils structurés facilitent le repérage des bons prestataires.' },
        { title: 'Activer les sous-traitants', visible: 'Confirmer leur disponibilité opérationnelle.', explanation: 'Distinguer les partenaires potentiels de ceux qui sont prêts à recevoir des occasions de service. L’entreprise peut ainsi évaluer sa capacité réellement disponible, plutôt que de se fier uniquement au nombre de profils dans sa base de données.' },
        { title: 'Faire correspondre l’offre et la demande', visible: 'Associer la demande à des sous-traitants pertinents.', explanation: 'Repérer les sous-traitants admissibles selon les besoins de service du client, son emplacement et l’état de préparation des prestataires. Cela réduit les recherches manuelles et améliore l’affectation de la capacité disponible.' },
        { title: 'Coordonner les communications', visible: 'Gérer les offres et les réponses.', explanation: 'Coordonner les communications entre les clients, les sous-traitants et l’équipe de répartition. Les prestataires reçoivent des occasions pertinentes et peuvent y répondre, tandis que l’entreprise suit l’évolution de chaque demande.' },
        { title: 'Confirmer la réservation', visible: 'Convenir clairement du service.', explanation: 'Suivre séparément l’acceptation du sous-traitant et la confirmation du client. L’entreprise peut ainsi mieux voir si une occasion de service a abouti à une entente confirmée.' },
        { title: 'Gérer les exceptions', visible: 'Résoudre les demandes qui exigent une intervention.', explanation: 'Repérer les demandes bloquées par l’indisponibilité de sous-traitants, l’expiration d’une offre, l’absence de réponse ou une couverture insuffisante. Elles peuvent être examinées, réattribuées au besoin ou confiées à l’équipe des opérations.' },
        { title: 'Gérer les opérations', visible: 'Garder une vue d’ensemble de l’activité.', explanation: 'Centraliser les demandes des clients, les profils des sous-traitants, les communications et l’avancement des réservations. L’équipe des opérations voit plus clairement la demande actuelle, l’offre disponible et les décisions encore à prendre.' }
      ],
      labels: [{ text: 'Demande des clients' }, { text: 'Offre des sous-traitants' }, { text: 'Parcours d’exception' }],
      spine: { label: 'Les opérations soutiennent l’ensemble du processus' },
      hint: 'Faites défiler dans toutes les directions · Survolez une étape ou sélectionnez-la au clavier',
      viewportLabel: 'Processus horizontal de répartition des services',
      scopeNote: 'Vue du processus d’affaires · Il ne s’agit pas d’une intégration en temps réel vérifiée.'
    }
  },
  communications: {
    title: 'Communications clients par IA',
    category: 'Solutions d’IA',
    description: 'Un système de communication par IA qui gère les demandes des clients, les échanges conversationnels, la prise de rendez-vous et la réactivation de clients.',
    capabilities: ['IA conversationnelle', 'Expérience client', 'Automatisation des communications'],
    coverAlt: 'Illustration de parcours distincts pour le traitement des demandes et les communications liées aux rendez-vous.',
    overview: {
      whatItIs: [
        'Un système de communication client par IA qui combine la gestion intelligente des demandes, des agents conversationnels vocaux et SMS, la prise de rendez-vous et la réactivation de clients.',
        'Le système aide les entreprises à répondre aux besoins des clients, à saisir des occasions et à gérer les échanges courants en réduisant le recours aux interventions manuelles.'
      ],
      challenges: [
        'Des appels manqués et des demandes de clients sans réponse.',
        'Des réponses tardives qui font perdre des occasions.',
        'Des échanges répétitifs qui mobilisent le temps du personnel.',
        'Un service client limité en dehors des heures d’ouverture.',
        'Une gestion manuelle des rendez-vous qui prend du temps.',
        'Des bases de données clients sous-utilisées.',
        'Des communications dispersées entre plusieurs canaux.'
      ],
      value: [
        'Des réponses aux clients plus rapides et cohérentes.',
        'Une disponibilité accrue pour communiquer avec les clients.',
        'Une charge administrative réduite.',
        'Une meilleure utilisation des bases de données clients existantes.',
        'Une gestion plus efficace des rendez-vous.',
        'Une capacité de communication accrue sans hausse proportionnelle des effectifs.'
      ],
      contribution: {
        lead: 'J’ai dirigé le projet de bout en bout, du problème de communication initial à la planification, la mise en œuvre, les essais et la préparation du lancement.',
        blocks: [
          { label: 'Problème', text: 'Des réponses lentes ou irrégulières faisaient perdre des demandes, tandis que les réservations devaient respecter la durée des services et les disponibilités du calendrier.' },
          { label: 'Mon rôle', text: 'J’ai défini les règles de tri des demandes et de prise de rendez-vous : comment recueillir, prioriser et acheminer les demandes, et quand une réponse vocale ou par SMS pouvait proposer ou modifier un horaire. J’ai développé et testé les parcours d’IA vocale et SMS, y compris la réservation, le report et l’annulation, puis préparé le système pour son lancement.' },
          { label: 'Portée', text: 'Les exemples vocaux, SMS et de réactivation étaient des processus distincts au sein d’un même système de communication; j’ai pris en charge le projet de l’idée jusqu’à la préparation du lancement.' }
        ]
      },
      cta: 'Comprendre le fonctionnement'
    },
    flow: {
      eyebrow: 'Communications clients par IA / Processus d’affaires',
      title: 'Fonctionnement des communications clients par IA',
      intro: 'Les demandes entrantes et la réactivation des clients convergent vers une étape commune de compréhension, puis se répartissent entre des échanges vocaux et SMS parallèles avant les prochaines actions et le suivi dans le CRM.',
      nodes: [
        { title: 'Demandes entrantes', visible: 'Recueillir l’intérêt de nouveaux clients.', explanation: 'Recueillir les demandes entrantes et les coordonnées pertinentes, dont la source de la demande lorsqu’elle est disponible. Les entreprises peuvent ainsi organiser la demande et réduire le risque de laisser passer des occasions.' },
        { title: 'Réactivation des clients', visible: 'Reprendre contact avec d’anciens prospects.', explanation: 'Repérer d’anciens clients et des prospects inactifs qui pourraient encore bénéficier des services de l’entreprise. Amorcer des échanges pertinents pour découvrir les occasions dans la clientèle existante, sans dépendre uniquement de l’acquisition de nouveaux clients.' },
        { title: 'Comprendre les besoins des clients', visible: 'Qualifier et prioriser les demandes.', explanation: 'Évaluer la nature, l’intention et la pertinence de chaque demande. Déterminer les besoins du client et le type de communication ou de suivi approprié afin de répartir l’attention plus efficacement.' },
        { title: 'Agent vocal IA', visible: 'Gérer des conversations téléphoniques naturelles.', explanation: 'Permettre aux clients d’échanger avec une réceptionniste vocale propulsée par l’IA, capable de comprendre les demandes et de soutenir les interactions courantes, notamment celles liées aux rendez-vous. Le personnel est ainsi moins sollicité pour les appels courants.' },
        { title: 'Agent SMS IA', visible: 'Échanger avec les clients par texto.', explanation: 'Utiliser l’IA conversationnelle pour comprendre les messages des clients, répondre de façon pertinente et poursuivre les échanges par SMS. Les clients peuvent communiquer à leur rythme, tandis que l’entreprise suit un processus de réponse plus cohérent.' },
        { title: 'Déterminer la prochaine action', visible: 'Transformer les échanges en décisions.', explanation: 'Déterminer la prochaine étape selon la demande du client, la conversation et les renseignements disponibles. Il peut s’agir de répondre à une question, de gérer un rendez-vous, de poursuivre l’échange ou de demander l’aide d’une personne.' },
        { title: 'Gestion des rendez-vous', visible: 'Réserver, reporter ou annuler.', explanation: 'Traiter les demandes de rendez-vous en vérifiant les disponibilités du calendrier et en gérant les réservations, les reports et les annulations. Cela réduit le travail administratif et simplifie les tâches de planification courantes pour les clients.' },
        { title: 'Suivi et transfert à une personne', visible: 'Poursuivre ou faire remonter les échanges.', explanation: 'Repérer les conversations qui demandent une attention supplémentaire et déterminer si un suivi ou l’intervention d’une personne est approprié. L’objectif est de ne pas laisser passer d’occasions, tout en reconnaissant les limites des communications automatisées.' },
        { title: 'CRM et suivi des communications', visible: 'Garder une vue claire des échanges avec les clients.', explanation: 'Organiser les renseignements sur les clients, l’état des demandes, l’historique des communications et l’activité liée aux rendez-vous. L’entreprise comprend mieux les échanges en cours et les besoins des clients auxquels il faut répondre.' }
      ],
      labels: [{ text: 'Point d’entrée A' }, { text: 'Point d’entrée B' }, { text: 'Canaux conversationnels parallèles' }, { text: 'Parcours de résultat' }],
      spine: { label: 'Le CRM soutient tout le cycle de communication' },
      hint: 'Faites défiler dans toutes les directions · Survolez une étape ou sélectionnez-la au clavier',
      viewportLabel: 'Processus horizontal de communication client par IA',
      scopeNote: 'Vue du processus d’affaires · Des processus complémentaires, sans intégration unique vérifiée.'
    }
  },
  knowledge: {
    title: 'B.R.A.I.N.',
    category: 'Solutions d’IA',
    description: 'Un système de connaissances organisationnelles qui transforme la documentation, les procédures et le savoir institutionnel en renseignements d’affaires accessibles grâce à l’IA.',
    capabilities: ['Gestion des connaissances', 'Génération augmentée par récupération (RAG)', 'Adoption de l’IA en entreprise'],
    coverAlt: 'Illustration d’une bibliothèque de procédures reliée à un assistant de recherche et à des sources documentaires.',
    overview: {
      whatItIs: [
        'Un système de connaissances organisationnelles propulsé par l’IA, conçu pour aider les entreprises à centraliser, organiser et consulter leurs connaissances internes.',
        'B.R.A.I.N. réunit procédures opérationnelles normalisées, documentation, guides de travail et mémoire organisationnelle à un assistant de connaissances qui repère l’information pertinente et fournit des conseils adaptés à l’entreprise.',
        'L’objectif est de rendre les connaissances organisationnelles plus accessibles, exploitables et utiles dans l’ensemble de l’entreprise.'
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
    description: 'Un assistant IA professionnel local d’abord qui transforme les conversations, le contexte professionnel et les connaissances en assistance intelligente et en actions d’affaires.',
    capabilities: ['IA contextuelle', 'Productivité au travail', 'Innovation produit'],
    coverAlt: 'Illustration représentative de Safiy-Agent, un assistant IA contextuel pour le travail, conçu selon une approche locale d’abord.',
    overview: {
      whatItIs: [
        'Safiy-Agent est un assistant IA professionnel conçu selon une approche locale d’abord. Il saisit les conversations, organise les connaissances professionnelles, fournit une aide contextuelle et soutient les actions dans les applications connectées.',
        'En combinant l’intelligence des réunions, la recherche de connaissances, l’assistance IA en temps réel et les intégrations d’applications, Safiy-Agent réduit l’écart entre les conversations professionnelles et la réalisation du travail.',
        'L’objectif est d’intégrer l’IA au quotidien professionnel plutôt que d’en faire un outil distinct auquel les utilisateurs doivent constamment retransmettre le contexte.'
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
        'Chez Browns, la rétroaction était plus rapide et personnelle. J’y ai réalisé plus de 400 000 $ en ventes individuelles en tenant compte du budget, des goûts et de l’intention du client — et en étant assez direct pour l’aider à décider. Le produit comptait; comprendre la personne comptait davantage.',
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

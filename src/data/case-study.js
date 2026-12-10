// Public-safe Nupa case study. P4 keeps this as a separate visitor section
// rather than a sixth project so the deliberate five-project structure stays
// intact. The copy is limited to repository-verifiable implementation facts and
// owner-confirmed statements; measured outcomes and current live-session claims
// remain explicitly separate.
export const NUPA_CASE_STUDY = Object.freeze({
  id: 'nour-os-nupa',
  route: '/case-study/nour-os-nupa',
  updated: '2026-12-09',
  decision: 'separate-section',
  ownerApproved: true,
  ownerDecision: '2026-12-09: career metrics, contribution boundaries, case study and illustrative covers approved; Nupa described as developed and deployed.',
  deploymentStatus: 'developed-and-deployed-restricted-private-beta',
  sourceRefs: Object.freeze([
    'README.md',
    'docs/architecture.md',
    'docs/nupa-interactive-agent.md',
    'src/ai-nour/portfolio-actions.js',
    'src/ai-nour/portfolio-presentation.js',
    'ai-nour/src/live/gateway.js',
    'ai-nour/src/controls/flags.js',
    'ai-nour/src/cost/service.js'
  ]),
  en: Object.freeze({
    eyebrow: 'Case study · Website experience',
    title: 'Nour OS & Nupa',
    lede: 'An immersive portfolio that remains browsable without an assistant. Nupa is an optional layer for questions and guided presentations.',
    explore: 'Open Professional Quick View',
    acquisition: 'Explore the Customer Acquisition workflow',
    contact: 'Contact Nour',
    sections: Object.freeze([
      Object.freeze(['A website, not a required presentation', 'The cards, professional journey, projects and interactive workflows are available through independent navigation. A guided presentation complements the experience; it does not replace the site.']),
      Object.freeze(['Architecture and boundaries', 'The portfolio is a static, data-driven site built with native ES modules. Nupa is a separate optional Cloudflare Worker with D1 storage, Gemini text and Live paths, and independently gated Google Workspace and Resend integrations. Earlier project records describe Nupa as developed and deployed in a restricted private beta; current availability depends on runtime configuration and authorization. Checked-in source configuration is not evidence that a capability is live or enabled at a particular time.']),
      Object.freeze(['Navigation and presentations', 'A shared action executor verifies the route, view and visible target before reporting success. Presentation scopes range from a short introduction to a complete multi-project tour, and visitors can browse independently or interrupt a session. This description does not claim that every live session or network transition completes without interruption.']),
      Object.freeze(['Contact and first-party confirmation', 'The Contact experience can work independently of Nupa. Conversation processing and Contact processing use separate consent paths, and mutation paths require verified authority and explicit first-party confirmation. Connected calendar, CRM and email actions remain gated by their own configuration and approvals.']),
      Object.freeze(['Spending and authorization controls', 'The Worker contains budget reservations, session and concurrency limits, leases and admin controls intended to bound usage and protect mutations. Usage values are internal estimates, not provider invoices. This case study does not assert a current spend total, provider balance or production configuration.']),
      Object.freeze(['Evidence status and limits', 'This is a source-verified description of the implementation, not a measured performance case study. Nupa was developed and deployed as a restricted private beta; the page does not claim current availability, a live voice session, customer adoption or measured visitor outcomes. Project visuals are illustrative or conceptual, and the repository evidence remains the source of record.'])
    ]),
    sourceNote: 'Owner-confirmed: Nupa was developed and deployed as a restricted private beta. No measured visitor outcome is claimed; current availability depends on runtime configuration.'
  }),
  fr: Object.freeze({
    eyebrow: 'Étude de cas · Expérience web',
    title: 'Nour OS et Nupa',
    lede: 'Un portfolio immersif qui reste navigable sans assistant. Nupa est une couche facultative pour poser des questions et explorer des présentations guidées.',
    explore: 'Ouvrir l’aperçu professionnel',
    acquisition: 'Voir le flux d’acquisition client',
    contact: 'Contacter Nour',
    sections: Object.freeze([
      Object.freeze(['Une expérience web, pas une présentation obligatoire', 'Les cartes, le parcours professionnel, les projets et les processus interactifs sont accessibles par navigation indépendante. Une présentation guidée complète l’expérience; elle ne remplace pas le site.']),
      Object.freeze(['Architecture et limites', 'Le portfolio est un site statique et piloté par les données, construit avec des modules ES natifs. Nupa est un Worker Cloudflare facultatif distinct, avec stockage D1, chemins de texte et Live Gemini, ainsi que des intégrations Google Workspace et Resend contrôlées séparément. Les documents antérieurs décrivent Nupa comme développé et déployé dans une version bêta privée restreinte; sa disponibilité actuelle dépend de la configuration d’exécution et des autorisations. La configuration présente dans le code ne prouve pas qu’une capacité est active ou accessible à un moment donné.']),
      Object.freeze(['Navigation et présentations', 'Un exécuteur d’actions partagé vérifie la route, la vue et la cible visible avant de confirmer un résultat. Les portées de présentation vont d’une courte introduction à une visite complète de plusieurs projets; le visiteur peut naviguer librement ou interrompre une séance. Cette description ne prétend pas que chaque séance en direct ou chaque transition réseau se termine sans interruption.']),
      Object.freeze(['Contact et confirmation par le visiteur', 'L’expérience Contact peut fonctionner indépendamment de Nupa. Le traitement des conversations et celui des demandes Contact utilisent des consentements distincts, et les mutations exigent une autorité vérifiée ainsi qu’une confirmation explicite du visiteur. Les actions liées au calendrier, au CRM et aux courriels restent contrôlées par leur configuration et leurs approbations.']),
      Object.freeze(['Dépenses et contrôles d’autorisation', 'Le Worker contient des réservations budgétaires, des limites de séance et de concurrence, des baux et des contrôles administratifs destinés à encadrer l’usage et à protéger les mutations. Les valeurs d’usage sont des estimations internes, et non des factures du fournisseur. Cette étude de cas ne revendique ni total de dépenses actuel, ni solde fournisseur, ni configuration de production.']),
      Object.freeze(['Statut des preuves et limites', 'Il s’agit d’une description de la mise en œuvre vérifiée par les sources, et non d’une étude de performance mesurée. Nupa a été développé et déployé dans une version bêta privée restreinte; la page ne revendique ni disponibilité actuelle, ni séance vocale en direct, ni adoption client, ni résultats de visite mesurés. Les visuels de projets sont illustratifs ou conceptuels, et les preuves du dépôt demeurent la source de référence.'])
    ]),
    sourceNote: 'Confirmé par Nour : Nupa a été développé et déployé dans une version bêta privée restreinte. Aucun résultat de visite mesuré n’est revendiqué; la disponibilité actuelle dépend de la configuration d’exécution.'
  })
});

export function nupaCaseStudyCopy(locale = 'en') {
  return NUPA_CASE_STUDY[locale === 'fr' ? 'fr' : 'en'];
}

// Public evidence labels for the six selected projects. These labels keep the
// source-described contribution separate from measured outcomes and authorized
// product artifacts. Owner confirmation is tracked in the Phase 4 record.
export const PROJECT_EVIDENCE = Object.freeze({
  acquisition: Object.freeze({
    id: 'acquisition',
    status: 'source-described',
    contributionConfirmed: false,
    outcomesMeasured: false,
    artifacts: Object.freeze([]),
    sourceRefs: Object.freeze(['src/data/projects.js', 'assets/Nour_Chkair-Resume.pdf']),
    note: Object.freeze({
      en: 'Evidence note: Source-based description of the acquisition workflow and Nour’s stated contribution. This version is tailored to contractors; the underlying flow is a reusable template. Value statements describe intended operating benefits, not measured client results. The card image is illustrative.',
      fr: 'Note sur les sources : description du processus d’acquisition et du rôle déclaré de Nour, fondée sur les sources du portfolio. Cette version est adaptée aux sous-traitants; le parcours sous-jacent est un modèle réutilisable. Les énoncés de valeur décrivent des bénéfices opérationnels visés, et non des résultats clients mesurés. L’image de couverture est illustrative.'
    })
  }),
  h2ops: Object.freeze({
    id: 'h2ops',
    status: 'source-described',
    contributionConfirmed: false,
    outcomesMeasured: false,
    artifacts: Object.freeze([]),
    sourceRefs: Object.freeze(['src/data/projects.js', 'assets/Nour_Chkair-Resume.pdf']),
    note: Object.freeze({
      en: 'Evidence note: Source-based description of the dispatch intake and coordination workflow. Coverage, contractor commitment, quoting and customer confirmation are presented as part of the wider process, not as a verified live integration. No measured dispatch outcome is claimed.',
      fr: 'Note sur les sources : description du formulaire de répartition et du processus de coordination, fondée sur les sources du portfolio. La couverture, l’engagement du sous-traitant, le devis et la confirmation du client font partie du processus élargi; il ne s’agit pas d’une intégration en direct vérifiée. Aucun résultat de répartition mesuré n’est revendiqué.'
    })
  }),
  communications: Object.freeze({
    id: 'communications',
    status: 'source-described',
    contributionConfirmed: false,
    outcomesMeasured: false,
    artifacts: Object.freeze([]),
    sourceRefs: Object.freeze(['src/data/projects.js', 'assets/Nour_Chkair-Resume.pdf']),
    note: Object.freeze({
      en: 'Evidence note: Source-based description of the voice, SMS, reactivation, appointment and human-handoff workflows and Nour’s stated project ownership. These are complementary workflows within one project, not a verified single live system. No call recording, deployment claim or measured response outcome is shown.',
      fr: 'Note sur les sources : description des processus vocaux, SMS et de prise de rendez-vous, ainsi que du rôle de Nour tel que déclaré. Les exemples vocaux et SMS sont des processus distincts, et non un système en direct unique et vérifié. Aucun enregistrement d’appel, déploiement ni résultat de réponse mesuré n’est présenté.'
    })
  }),
  knowledge: Object.freeze({
    id: 'knowledge',
    status: 'source-described',
    contributionConfirmed: false,
    outcomesMeasured: false,
    artifacts: Object.freeze([]),
    sourceRefs: Object.freeze(['src/data/projects.js', 'assets/Nour_Chkair-Resume.pdf']),
    note: Object.freeze({
      en: 'Evidence note: Source-based description of the operating-library structure and the assistant experience. The library and retrieval prototype are complementary; access boundaries are part of the described design. No automatic synchronization or measured adoption result is claimed.',
      fr: 'Note sur les sources : description de la structure de la bibliothèque opérationnelle et de l’expérience de l’assistant, fondée sur les sources du portfolio. La bibliothèque et le prototype de récupération sont complémentaires; les limites d’accès font partie de la conception décrite. Aucune synchronisation automatique ni résultat d’adoption mesuré n’est revendiqué.'
    })
  }),
  safiy: Object.freeze({
    id: 'safiy',
    status: 'source-described',
    contributionConfirmed: false,
    outcomesMeasured: false,
    artifacts: Object.freeze([]),
    sourceRefs: Object.freeze(['src/data/projects.js', 'assets/Nour_Chkair-Resume.pdf']),
    note: Object.freeze({
      en: 'Evidence note: Source-based description of the local-first assistant. Nour built the product; the page does not claim a current production deployment, live customer adoption or measured productivity results.',
      fr: 'Note sur les sources : description de l’assistant local d’abord, fondée sur les sources du portfolio. Nour a construit le produit; la page ne revendique ni un déploiement en production actuel, ni une adoption client en direct, ni des résultats de productivité mesurés.'
    })
  }),
  nupa: Object.freeze({
    id: 'nupa',
    status: 'source-described',
    contributionConfirmed: true,
    outcomesMeasured: false,
    artifacts: Object.freeze([]),
    sourceRefs: Object.freeze([
      'src/data/projects.js',
      'README.md',
      'docs/architecture.md',
      'docs/nupa-interactive-agent.md',
      'src/ai-nour/portfolio-actions.js',
      'src/ai-nour/portfolio-presentation.js',
      'ai-nour/src/live/gateway.js',
      'ai-nour/src/controls/flags.js',
      'ai-nour/src/cost/service.js',
      'assets/Nour_Chkair-Resume.pdf'
    ]),
    note: Object.freeze({
      en: 'Evidence note: Source-based description of the deployed Nupa assistant and the portfolio it runs in. Voice, email, booking and connected actions depend on runtime configuration and authorization. No measured visitor outcome, adoption or performance result is claimed. The cover is illustrative.',
      fr: 'Note sur les sources : description de l’assistant Nupa déployé et du portfolio dans lequel il fonctionne, fondée sur les sources du portfolio. La voix, les courriels, la réservation et les actions connectées dépendent de la configuration d’exécution et des autorisations. Aucun résultat de visite, d’adoption ou de performance mesuré n’est revendiqué. La couverture est illustrative.'
    })
  })
});

export function projectEvidenceFor(id, locale = 'en') {
  const evidence = PROJECT_EVIDENCE[id];
  if (!evidence) return null;
  return { ...evidence, note: evidence.note[locale === 'fr' ? 'fr' : 'en'] };
}

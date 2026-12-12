// Public evidence labels for the five selected projects. These labels keep the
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
      en: 'Evidence note: Source-based description of the local-first assistant and its open-source Meeting Transcriber provenance. Nour’s contribution is limited to the knowledge and release layer. The page does not claim a current production deployment, live customer adoption or measured productivity results.',
      fr: 'Note sur les sources : description de l’assistant local d’abord et de sa provenance liée au projet libre Meeting Transcriber, fondée sur les sources du portfolio. La contribution de Nour se limite à la couche des connaissances et des versions. La page ne revendique ni un déploiement en production actuel, ni une adoption client en direct, ni des résultats de productivité mesurés.'
    })
  })
});

export function projectEvidenceFor(id, locale = 'en') {
  const evidence = PROJECT_EVIDENCE[id];
  if (!evidence) return null;
  return { ...evidence, note: evidence.note[locale === 'fr' ? 'fr' : 'en'] };
}

// Canonical public career facts. Values that appear in the résumé and on the
// site are defined once here so validation can detect drift between surfaces.
export const CAREER_FACTS = Object.freeze({
  individualSales: Object.freeze({
    value: '$400K+',
    enLabel: 'individual sales at Browns in under a year',
    frValue: 'Plus de 400 k$',
    frLabel: 'ventes individuelles chez Browns en moins d’un an'
  }),
  associatesCoached: Object.freeze({
    value: '10+',
    enLabel: 'associates trained',
    frValue: 'Plus de 10',
    frLabel: 'collègues formés'
  }),
  teamSalesGrowth: Object.freeze({
    value: '15%',
    enLabel: 'team sales improvement',
    frValue: '15 %',
    frLabel: 'hausse des ventes de l’équipe'
  }),
  qualifiedLeads: Object.freeze({
    value: 'Highest',
    enLabel: 'qualified leads at MPN in a two-week period',
    frValue: 'Le plus élevé',
    frLabel: 'prospects qualifiés chez MPN en deux semaines'
  })
});

export const PROFILE_PROOF = `Co-founder at H2Ops · ${CAREER_FACTS.individualSales.value} in sales at Browns · ${CAREER_FACTS.associatesCoached.value} associates coached`;
export const PROFILE_PROOF_FR = `Cofondateur de H2Ops · ${CAREER_FACTS.individualSales.frValue} en ventes chez Browns · ${CAREER_FACTS.associatesCoached.frValue.toLowerCase()} collègues accompagnés`;

export const CAREER_FACT_REFS = Object.freeze({
  individualSales: 'src/data/professional-facts.js#individualSales',
  associatesCoached: 'src/data/professional-facts.js#associatesCoached',
  teamSalesGrowth: 'src/data/professional-facts.js#teamSalesGrowth',
  qualifiedLeads: 'src/data/professional-facts.js#qualifiedLeads'
});

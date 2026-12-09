// Spoken variants for facts whose rendered copy uses different typography or numbers.
const anchors = [
  [/political science and economics/i, 'political science and economics'],
  [/sales,?\s+business systems,?\s+and applied ai/i, 'sales, business systems and applied AI'],
  [/sciences politiques et l[’']économie/i, 'sciences politiques et l’économie'],
  [/vente,?\s+en systèmes d[’']affaires et en ia appliquée/i, 'vente, en systèmes d’affaires et en IA appliquée'],
  [/(?:\bten|\b10) (?:sales )?associates/i, 'more than ten associates'],
  [/(?:four hundred thousand|400[,\s]?000|\$400k)/i, 'over $400,000 individually'],
  [/(?:dix|10) collègues/i, 'plus de dix collègues'],
  [/(?:quatre cent mille|400[\s\u202f]?000)/i, 'plus de 400 000 $ en ventes individuelles'],
  [/incentives and second[- ]order effects/i, 'incentives and second-order effects'],
  [/incitatifs et (?:les )?effets indirects/i, 'les incitatifs et les effets indirects'],
  [/customer (?:conversations|interviews)/i, 'customer conversations'],
  [/small tests/i, 'small tests'],
  [/customer (?:requests|intake)|service (?:requests|intake)/i, 'customer intake'],
  [/contractor (?:availability|readiness)|available contractors/i, 'contractor readiness and service coverage'],
  [/match(?:es|ing) (?:jobs|contractors|a service request)|job matching/i, 'job matching'],
  [/coverage|service area/i, 'service coverage'],
  [/confirm(?:ation)? (?:number|reference)|booking confirmation/i, 'booking confirmation'],
  [/analyse des demandes|réception des demandes/i, 'réception des demandes'],
  [/demo(?:s|nstrations)? personnalisées/i, 'démonstrations personnalisées'],
  [/personali[sz]ed demos|tailored (?:sales )?demos/i, 'personalized demos'],
  [/automat(?:ed|ing) follow[- ]ups?/i, 'automated follow-up'],
  [/reduc(?:es|ing|ed) (?:admin|administrative) work/i, 'Reduced administrative and operational workload']
];

export function matchNarration(spoken, seen = new Set()) {
  const tail = String(spoken || '').slice(-260).replace(/[’']/g, '’');
  const exact = anchors.map(([phrase, quote]) => ({ index: tail.search(phrase), quote }))
    .filter(({ index, quote }) => index >= 0 && !seen.has(quote.toLowerCase()))
    .sort((first, second) => first.index - second.index)
    .map(({ quote }) => quote);
  const related = [];
  // Unscripted explanations can also match a phrase verbatim. A longer match
  // keeps common connecting words from sending the pointer across the page.
  const words = tail.trim().split(/\s+/).slice(-20);
  for (let end = words.length; end >= Math.max(4, words.length - 4); end--) {
    for (const length of [6, 5, 4]) {
      if (end < length) continue;
      const quote = words.slice(end - length, end).join(' ').replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}$]+$/gu, '');
      if (quote.length >= 22 && !seen.has(quote.toLowerCase())) related.push(quote);
    }
  }
  return { exact, related: [...new Set(related)] };
}

export function narrationQuotes(spoken) {
  const { exact, related } = matchNarration(spoken);
  return [...exact, ...related];
}

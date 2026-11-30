/**
 * Central pronunciation dictionary for spoken Nupa responses.
 *
 * The written forms are canonical and must remain unchanged in the portfolio,
 * chat text, transcripts and knowledge base. The spoken forms are guidance for
 * the Live voice model only.
 */
export const PRONUNCIATION_ENTRIES = Object.freeze([
  {
    id: 'nour-chkair',
    written: 'Nour Chkair',
    spoken: { en: 'Nour Chkèr', fr: 'Nour Chkèr' },
    note: 'French è as in “père”; one continuous “shkèr”; never “Chk-eye-er” or separate “ai” sounds.'
  },
  {
    id: 'brain',
    written: 'B.R.A.I.N.',
    spoken: { en: 'brain', fr: 'brain' },
    note: 'Say the English word “brain”; never spell B-R-A-I-N.'
  },
  {
    id: 'safiy',
    written: 'Safiy-Agent',
    spoken: { en: 'SAH-fee agent', fr: 'SAH-fee agent' },
    note: ''
  },
  {
    id: 'h2ops',
    written: 'H2Ops',
    spoken: { en: 'H-two-ops', fr: 'H-two-ops' },
    note: ''
  },
  {
    id: 'h2ops-brain',
    written: 'H2Ops Brain',
    spoken: { en: 'H-two-ops Brain', fr: 'H-two-ops Brain' },
    note: 'Use the English word “brain”, not the letters.'
  },
  {
    id: 'mpn-capital-markets',
    written: 'MPN Capital Markets',
    spoken: { en: 'M-P-N Capital Markets', fr: 'M-P-N Capital Markets' },
    note: ''
  }
]);

function languageFor(locale) {
  return locale === 'fr' ? 'fr' : 'en';
}

export function pronunciationGuidance(locale = 'en') {
  const language = languageFor(locale);
  const heading = language === 'fr'
    ? 'PRONONCIATION (à l’oral seulement; conservez les noms écrits)'
    : 'PRONUNCIATION (speech only; keep written names unchanged)';
  const lines = PRONUNCIATION_ENTRIES.map((entry) => {
    const spoken = entry.spoken[language] || entry.spoken.en;
    return `- ${entry.written} → “${spoken}”${entry.note ? ` — ${entry.note}` : ''}`;
  });
  const writtenRule = language === 'fr'
    ? 'À l’écrit et dans les transcriptions, écrivez toujours les formes originales.'
    : 'In written text and transcripts, always write the original forms exactly.';
  const demonstrationRule = language === 'fr'
    ? 'Lorsque vous démontrez une prononciation, dites la forme orale mais gardez la forme écrite originale.'
    : 'When demonstrating pronunciation, say the spoken form but keep the original spelling in text/transcripts.';
  return `${heading}\n${lines.join('\n')}\n${writtenRule}\n${demonstrationRule}`;
}

export function writtenNameGuidance() {
  const names = PRONUNCIATION_ENTRIES.map((entry) => entry.written).join(', ');
  return `Written names: always write ${names} exactly as shown; phonetic spellings are speech guidance only.`;
}

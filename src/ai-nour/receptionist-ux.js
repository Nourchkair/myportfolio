function normalized(text) {
  return String(text || '').toLocaleLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019\u02bc]/g, "'").replace(/\s+/g, ' ').trim();
}

const BOOKING = /\b(book|schedule|set up|arrange|have|request)\s+(?:a\s+)?(?:(?:quick|short|brief|introductory|discovery|20[- ]minute)\s+)?(?:meeting|call|appointment|time)\b|\bmeet(?:ing)?\s+with\s+(?:nour|him)\b|\bcalendar\s+(?:a\s+)?(?:meeting|call)\b|\b(?:availability|available times|available slots)\s+(?:to|for)\s+(?:meet|talk|a meeting)\b|\bwhen can i meet\b|\b(prendre|planifier|fixer|organiser|reserver)\s+(?:un\s+)?(?:court\s+)?(?:rendez-vous|appel|rencontre)\b|\brencontrer\s+nour\b|\bdisponibilites?\b/i;
const MANAGEMENT = /\b(reschedule|re-?schedule|move|cancel|change)\s+(?:my\s+)?(?:meeting|appointment|booking|time)\b|\b(my\s+)?appointment\s+(?:is|was)\s+already\s+booked\b|\b(check|review|manage)\s+my\s+(?:meeting|appointment|booking)\b|\b(deplacer|reporter|annuler|modifier|gerer|consulter)\s+(?:mon|ma|mes|le|la|les)?\s*(?:rendez-vous|appel|rencontre)\b|\bmon rendez-vous\s+(?:existant|deja reserve)\b/i;
const CONTACT = [
  /\b(contact|reach out to|get in touch with|email|write to|talk to|speak with|discuss with)\s+(?:nour|him)\b/i,
  /\b(?:i|we)(?:'d| would| want to| need to| wanna)?\s+(?:like to |love to )?(?:contact|reach|talk to|speak with|discuss with|work with|hire)\s+(?:nour|him)\b/i,
  /\b(?:we are|we're|i am|i'm)\s+(?:hiring|recruiting)\s+(?:for\s+)?(?:nour|him)\b/i,
  /\b(?:we want to|we'd like to|i want to|i'd like to)\s+recruit\s+(?:nour|him)\b/i,
  /\b(job opportunity|employment opportunity|recruit(?:ing|ment)? opportunity)\s+(?:for|with)\s+(?:nour|him)\b/i,
  /\b(propose|discuss|explore)\s+(?:a\s+)?(?:collaboration|partnership|project|consulting|mandate)\s+with\s+nour\b/i,
  /\b(?:i'm|i am|we're|we are)\s+(?:interested in|looking for|seeking)\s+(?:ai\s+)?(?:consulting|a consultant|professional advice|collaboration|a partnership|a project)\b/i,
  /\b(?:we need|i need)\s+(?:ai\s+)?(?:consulting|a consultant|professional advice|help with an? (?:ai|business) project)\b/i,
  /\b(?:je\s+|j')(?:veux|voudrais|souhaite|souhaiterais|souhaitons|voudrions|aimerais|aimerions|dois)\s+(?:contacter|parler a|echanger avec|discuter avec|collaborer avec|travailler avec|engager)\s+nour\b/i,
  /\bcontacter\s+nour\b/i,
  /\b(opportunite|poste|recrutement|mandat|projet|collaboration|consultation)\s+(?:professionnel(?:le)?\s+)?(?:pour|avec)\s+nour\b/i,
  /\b(?:je|nous)\s+(?:cherche|recherche|cherchons|recherchons)\s+(?:un|une|des)?\s*(?:consultant|consultation|conseil|collaboration|partenaire|projet ia)\b/i
];

export function classifyReceptionistIntent(text) {
  const value = normalized(text);
  if (!value || /^(?:no(?: thanks)?|cancel(?: that)?|stop|never mind|forget it|not interested|not now|non(?: merci)?|ne veux plus|laisse tomber|annule ca|pas maintenant)[.!\s]*$/i.test(value)) return null;
  if (MANAGEMENT.test(value)) return 'manage';
  if (BOOKING.test(value)) return 'booking';
  if (CONTACT.some((signal) => signal.test(value))) return 'inquiry';
  return null;
}

function inferInquiryType(text) {
  const value = normalized(text);
  if (/\b(recruit|recruiting|hiring|job opportunity|role|poste|recrutement|embauche|candidature)\b/i.test(value)) return 'recruitment';
  if (/\b(partner|partnership|collaborat|collaboration|partenariat|ensemble)\b/i.test(value)) return 'partnership';
  if (/\b(press|media|journalist|podcast|presse|journaliste|media)\b/i.test(value)) return 'media';
  if (/\b(consult|advis|conseil|consultation|ai consulting)\b/i.test(value)) return 'consulting';
  return 'general';
}

export function prefillInquiryFromConversation(messages = []) {
  const visitors = messages.filter((message) => message?.role === 'user' && typeof message.content === 'string').slice(-8).map((message) => message.content.trim()).filter(Boolean);
  const all = visitors.join('\n');
  const email = all.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,63}/i)?.[0]?.toLowerCase() || '';
  const explicitName = all.match(/\b(?:my name is|my name's|i am called|i'm called|mon nom est)\s+([^\n,;.!?]{2,100})/i)?.[1]
    || all.match(/\bje m'appelle\s+([^\n,;.!?]{2,100})/i)?.[1]
    || '';
  const explicitOrganization = all.match(/\b(?:i work at|i work for|i'm with|i am with|my company is|my organization is)\s+([^\n,;.!?]{2,100})/i)?.[1]
    || all.match(/\b(?:je travaille chez|je représente|je represente|mon entreprise est|mon organisme est)\s+([^\n,;.!?]{2,100})/i)?.[1]
    || '';
  const relevant = visitors.filter((text) => classifyReceptionistIntent(text) === 'inquiry' || /\b(?:project\w*|consult\w*|recruit\w*|hir\w*|collaborat\w*|partnership\w*|projet\w*|consultation\w*|recrut\w*|collaboration\w*)\b/i.test(normalized(text)));
  const sourceSummary = (relevant.at(-1) || visitors.at(-1) || '');
  const summary = sourceSummary
    .replace(/\b(?:my name is|my name's|i am called|i'm called|mon nom est)\s+[^\n,;.!?]{2,100}/gi, '')
    .replace(/\b(?:i work at|i work for|i'm with|i am with|my company is|my organization is)\s+[^\n,;.!?]{2,100}/gi, '')
    .replace(/\bje m'appelle\s+[^\n,;.!?]{2,100}/gi, '')
    .replace(/\b(?:je travaille chez|je représente|je represente|mon entreprise est|mon organisme est)\s+[^\n,;.!?]{2,100}/gi, '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,63}/gi, '')
    .replace(/\b(?:please\s+)?(?:email|contact me|reach me)(?:\s+at)?\b.*$/i, '')
    .replace(/\b(?:veuillez\s+)?(?:m'ecrire|me joindre|me contacter)(?:\s+a)?\b.*$/i, '')
    .replace(/^[\s,.!?;:-]+|[\s,.!?;:-]+$/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 1200);
  return {
    fullName: explicitName.trim().split(/\s+(?:and|et|because|car)\s+/i)[0].slice(0, 120),
    email,
    organization: explicitOrganization.trim().slice(0, 160),
    summary,
    inquiryType: inferInquiryType(relevant.join('\n'))
  };
}

const TASK_FIELDS = [
  'workflow', 'stage', 'action', 'requestKey', 'sessionId', 'details', 'inquiryDetails',
  'bookingDetails', 'inquiryId', 'inquiryPrefilled', 'submissionStarted', 'appointment', 'selectedSlot', 'statusMessage', 'statusKind', 'operationResult',
  'appointmentId', 'completedAt', 'prefill', 'recovering', 'availability', 'operationMissing'
];

// Keep short-lived drafts resumable after a reload, while making it structurally
// impossible for a confirmation bearer token to enter browser storage.
export function tokenFreeReceptionistTask(task) {
  if (!task || typeof task !== 'object') return null;
  const stored = Object.fromEntries(TASK_FIELDS.filter((key) => Object.hasOwn(task, key)).map((key) => [key, task[key]]));
  const redact = (value) => {
    if (Array.isArray(value)) return value.map(redact);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !/(?:token|confirmation|secret|credential)/i.test(key))
      .map(([key, nested]) => [key, redact(nested)]));
  };
  return JSON.parse(JSON.stringify(redact(stored)));
}

export function isReceptionistDismissal(text) {
  return /^(?:no|no thanks|cancel that|never mind|forget it|stop|not now|non|non merci|annule ca|laisse tomber|pas maintenant|abandonner)[.!\s]*$/i.test(normalized(text));
}

// A 404 from status is not proof that the original request never arrived: it
// may still be in flight before its operation row is created. Reuse the exact
// idempotency key and payload in that case; only a definitive failed result
// starts a new operation key.
export function retryReceptionistOperation(task, idFactory) {
  if (!task || typeof task !== 'object' || !task.action || !task.details || typeof idFactory !== 'function') return null;
  const reuse = task.operationMissing === true;
  if (!reuse) task.requestKey = idFactory();
  task.operationMissing = false;
  return { action: task.action, details: task.details, requestKey: task.requestKey, reuse };
}

export function formatReceptionistTime(timestamp, locale, timezone) {
  const language = locale === 'fr' ? 'fr-CA' : 'en-CA';
  return new Intl.DateTimeFormat(language, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: timezone || 'America/Toronto'
  }).format(new Date(timestamp));
}

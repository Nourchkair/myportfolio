import { LINKEDIN_URL } from '../data/profile.js';

export const PRESENTATION_CONTINUITY_KEY = 'ainour:presentation-continuity:v1';
export const PRESENTATION_CONTINUITY_TTL_MS = 4 * 60 * 60 * 1000;
export const PRESENTATION_INTEREST_TAGS = Object.freeze([
  'sales', 'leadership', 'commercial strategy', 'applied AI', 'business systems',
  'operations', 'product', 'hiring', 'consulting', 'career'
]);

const allowedScopes = new Set(['intro', 'all', 'career', 'projects', 'highlights', 'personalized', 'me', 'brain', 'journey']);
const safeRoute = /^\/(?:home|me(?:\/brain)?|journey(?:\/[a-z0-9-]+)?|professional-overview|case-study\/nour-os-nupa|projects\/[a-z0-9-]+(?:\/flow(?:\/[a-z0-9-]+)?)?|contact)$/;
const safeDownloads = new Set(['assets/Nour_Chkair-Resume.pdf']);
const safeExternalLinks = new Set([LINKEDIN_URL]);

function getSessionStorage() {
  try { return globalThis.sessionStorage; } catch { return null; }
}

function boundedStrings(values, limit = 100, maxLength = 120) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value) => typeof value === 'string' && value.length > 0 && value.length <= maxLength))]
    .slice(0, limit);
}

function normalizeScope(scope) {
  if (allowedScopes.has(scope)) return scope;
  if (typeof scope === 'string' && /^project:[a-z][a-z0-9-]{0,50}$/.test(scope)) return scope;
  return null;
}

function normalizeTour(tour) {
  if (!tour || typeof tour !== 'object') return null;
  const scope = normalizeScope(tour.scope);
  const locale = tour.locale === 'fr' ? 'fr' : tour.locale === 'en' ? 'en' : null;
  const stepIds = boundedStrings(tour.stepIds, 100);
  const presentedIds = boundedStrings(tour.presentedIds, 100);
  const index = Number(tour.index);
  if (!scope || !locale || !stepIds.length || !Number.isInteger(index) || index < 0 || index >= stepIds.length) return null;
  const tags = boundedStrings(tour.interestTags, 10, 40).filter((tag) => PRESENTATION_INTEREST_TAGS.includes(tag));
  return {
    scope,
    locale,
    stepIds,
    presentedIds: presentedIds.filter((id) => stepIds.includes(id)),
    index,
    caseStudyIds: boundedStrings(tour.caseStudyIds, 5, 50),
    excludedProjectIds: boundedStrings(tour.excludedProjectIds, 5, 50),
    interestTags: tags,
    focus: typeof tour.focus === 'string' ? tour.focus.slice(0, 120) : ''
  };
}

function normalizeRecap(recap) {
  if (!recap || typeof recap !== 'object' || typeof recap.content !== 'string') return null;
  const content = recap.content.slice(0, 12000);
  const links = (Array.isArray(recap.links) ? recap.links : []).flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const { label, route, href, download, target } = item;
    if (typeof label !== 'string' || !label.trim()) return [];
    if (typeof route === 'string' && safeRoute.test(route)) return [{ label: label.slice(0, 100), route }];
    if (typeof href === 'string' && safeDownloads.has(href) && download === 'Nour_Chkair-Resume.pdf') {
      return [{ label: label.slice(0, 100), href, download }];
    }
    if (typeof href === 'string' && safeExternalLinks.has(href) && target === '_blank') {
      return [{ label: label.slice(0, 100), href, target: '_blank' }];
    }
    return [];
  }).slice(0, 30);
  const handoverTypes = new Set(['general', 'consulting', 'recruitment']);
  return {
    content,
    links,
    locale: recap.locale === 'fr' ? 'fr' : 'en',
    handoverType: handoverTypes.has(recap.handoverType) ? recap.handoverType : 'general',
    handoverSummary: typeof recap.handoverSummary === 'string' ? recap.handoverSummary.slice(0, 1200) : ''
  };
}

export function readPresentationContinuity(storage = getSessionStorage(), now = Date.now()) {
  try {
    const raw = storage?.getItem(PRESENTATION_CONTINUITY_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw);
    const updatedAt = Number(record?.updatedAt);
    if (record?.version !== 1 || !Number.isFinite(updatedAt) || updatedAt > now + 60_000 ||
        now - updatedAt > PRESENTATION_CONTINUITY_TTL_MS) {
      storage.removeItem(PRESENTATION_CONTINUITY_KEY);
      return null;
    }
    const tour = normalizeTour(record.tour);
    const recap = normalizeRecap(record.recap);
    if (!tour && !recap) {
      storage.removeItem(PRESENTATION_CONTINUITY_KEY);
      return null;
    }
    return { version: 1, updatedAt, tour, recap };
  } catch {
    try { storage?.removeItem(PRESENTATION_CONTINUITY_KEY); } catch {}
    return null;
  }
}

export function writePresentationContinuity({ tour = null, recap = null } = {}, storage = getSessionStorage(), now = Date.now()) {
  try {
    if (!storage) return null;
    const safeTour = normalizeTour(tour);
    const safeRecap = normalizeRecap(recap);
    if (!safeTour && !safeRecap) {
      storage?.removeItem(PRESENTATION_CONTINUITY_KEY);
      return null;
    }
    const record = { version: 1, updatedAt: now, tour: safeTour, recap: safeRecap };
    storage?.setItem(PRESENTATION_CONTINUITY_KEY, JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

export function clearPresentationContinuity(storage = getSessionStorage()) {
  try { storage?.removeItem(PRESENTATION_CONTINUITY_KEY); } catch {}
}

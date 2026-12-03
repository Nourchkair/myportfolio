import { validateToolCall } from './registry.js';
import { planPortfolioEvidence } from '../../../src/ai-nour/visual-evidence.js';
export { VISUAL_INITIATIVE } from '../../../src/ai-nour/visual-evidence.js';

export function visualIntent(message, context = {}) {
  return planPortfolioEvidence(message, context, validateToolCall);
}

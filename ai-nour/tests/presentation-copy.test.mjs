import test from 'node:test';
import assert from 'node:assert/strict';
import {
  presentationBriefing,
  presentationDeferred,
  presentationOpening,
  presentationReadyQuestion,
  presentationReadyReplies
} from '../../src/ai-nour/presentation-copy.js';

test('the tour briefing explains the experience before asking for confirmation', () => {
  for (const locale of ['en', 'fr']) {
    const briefing = presentationBriefing(locale, locale === 'fr' ? 'environ 9 à 12 minutes' : 'about 9 to 12 minutes');
    assert.match(briefing, locale === 'fr' ? /visite interactive/ : /interactive tour/i);
    assert.match(briefing, locale === 'fr' ? /interrompre|pause/ : /interrupt|pause/i);
    assert.match(briefing, locale === 'fr' ? /minutes/ : /minutes/);
    assert.equal(presentationReadyQuestion(locale).length > 0, true);
    assert.equal(presentationReadyReplies(locale).length, 3);
    assert.match(presentationDeferred(locale), locale === 'fr' ? /Pas de problème/ : /No worries/);
  }
});

test('the tour copy speaks as I, not as Nupa in the third person', () => {
  for (const locale of ['en', 'fr']) {
    assert.doesNotMatch(presentationOpening(locale), /Nupa (?:can|peut)/i);
    assert.match(presentationOpening(locale), locale === 'fr' ? /Je peux/ : /I can/);
  }
});

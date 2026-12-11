import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyReceptionistIntent } from '../src/sessions/receptionist-intent.js';
import { isReceptionistTool } from '../src/tools/registry.js';
import { isReceptionistDismissal, prefillInquiryFromConversation, retryReceptionistOperation, tokenFreeReceptionistTask } from '../../src/ai-nour/receptionist-ux.js';

test('professional contact intent is recognized in English and French without treating portfolio questions as leads', () => {
  for (const [text, expected] of [
    ['I would like to contact Nour about a role on our team', 'inquiry'],
    ['We are recruiting Nour for an engineering position', 'inquiry'],
    ['We’re recruiting Nour for an AI product role', 'inquiry'],
    ['I am interested in AI consulting for my company', 'inquiry'],
    ['Nous souhaitons discuter d’un projet professionnel avec Nour', 'inquiry'],
    ['Je voudrais contacter Nour pour une collaboration', 'inquiry'],
    ['J’aimerais travailler avec Nour sur une consultation IA', 'inquiry'],
    ['Nous recherchons un consultant en IA', 'inquiry'],
    ['I want to schedule a meeting with Nour', 'booking'],
    ['I’d like to book a short call with Nour', 'booking'],
    ['Can I book a quick call?', 'booking'],
    ['Je voudrais prendre un court appel avec Nour', 'booking'],
    ['Je veux planifier un rendez-vous avec Nour', 'booking'],
    ['Can I reschedule my appointment?', 'manage'],
    ['Please cancel my appointment', 'manage'],
    ['Je dois annuler mon rendez-vous', 'manage']
  ]) assert.equal(classifyReceptionistIntent(text), expected, text);

  for (const text of [
    'How did Nour build the appointment workflow in this project?',
    'What is AI consulting in general?',
    'Tell me about the recruiting project in his portfolio',
    'Thanks, yes',
    'Cancel that',
    'I want to cancel the presentation, not my appointment'
  ]) assert.equal(classifyReceptionistIntent(text), null, text);
});

test('voice-safe receptionist tools are identifiable for narrow server-side allowlisting', () => {
  assert.equal(isReceptionistTool('offerInquiryWorkflow'), true);
  assert.equal(isReceptionistTool('lookupMeetingAvailability'), true);
  assert.equal(isReceptionistTool('selectMeetingSlot'), true);
  assert.equal(isReceptionistTool('offerAppointmentRecoveryWorkflow'), true);
  assert.equal(isReceptionistTool('openProject'), false);
});

test('conversation-prefill avoids asking twice for explicit details and keeps drafts token-free', () => {
  const prefill = prefillInquiryFromConversation([
    { role: 'user', content: 'My name is Alex Morgan and I work at Synthetic Studio.' },
    { role: 'assistant', content: 'What brings you here?' },
    { role: 'user', content: 'We’re recruiting Nour for an AI product role. Please email alex@example.invalid' }
  ]);
  assert.equal(prefill.fullName, 'Alex Morgan');
  assert.equal(prefill.organization, 'Synthetic Studio');
  assert.equal(prefill.email, 'alex@example.invalid');
  assert.equal(prefill.inquiryType, 'recruitment');
  assert.match(prefill.summary, /recruiting Nour/);
  assert.doesNotMatch(prefill.summary, /alex@example.invalid|Maya Chen|Synthetic Studio/);
  const french = prefillInquiryFromConversation([
    { role: 'user', content: 'Mon nom est Élodie Martin et je travaille chez Atelier Synthétique.' },
    { role: 'user', content: 'Nous voudrions discuter d’une collaboration avec Nour. Mon adresse est elodie@example.invalid.' }
  ]);
  assert.equal(french.fullName, 'Élodie Martin');
  assert.equal(french.organization, 'Atelier Synthétique');
  assert.equal(french.email, 'elodie@example.invalid');
  assert.equal(french.inquiryType, 'partnership');
  assert.match(french.summary, /collaboration avec Nour/);
  assert.doesNotMatch(french.summary, /elodie@example.invalid|Élodie Martin|Atelier Synthétique/);

  const persisted = tokenFreeReceptionistTask({
    workflow: 'inquiry', requestKey: 'opaque-request-key',
    confirmationToken: 'top-level-secret',
    details: { email: 'alex@example.invalid', confirmationToken: 'nested-secret', consent: { store: true } },
    confirmation: { token: 'never-persist' }
  });
  assert.equal(JSON.stringify(persisted).includes('secret'), false);
  assert.equal(JSON.stringify(persisted).includes('never-persist'), false);
  assert.equal(isReceptionistDismissal('Pas maintenant.'), true);
  assert.equal(isReceptionistDismissal('yes'), false);
});

test('missing operation retries preserve the key and exact details; definitive failures get a new key', () => {
  const details = { appointmentId: 'synthetic-appointment-id', revision: 4, startUtc: 1_800_000_000_000 };
  let generated = 0;
  const idFactory = () => `new-operation-${++generated}`;
  const missing = { action: 'reschedule', requestKey: 'original-operation-key', details, operationMissing: true };
  const retryMissing = retryReceptionistOperation(missing, idFactory);
  assert.deepEqual(retryMissing, { action: 'reschedule', details, requestKey: 'original-operation-key', reuse: true });
  assert.equal(missing.requestKey, 'original-operation-key');
  assert.equal(missing.details, details);
  assert.equal(generated, 0);

  const failed = { action: 'inquiry', requestKey: 'failed-operation-key', details, operationMissing: false };
  const retryFailed = retryReceptionistOperation(failed, idFactory);
  assert.deepEqual(retryFailed, { action: 'inquiry', details, requestKey: 'new-operation-1', reuse: false });
  assert.equal(failed.requestKey, 'new-operation-1');
  assert.equal(generated, 1);
});

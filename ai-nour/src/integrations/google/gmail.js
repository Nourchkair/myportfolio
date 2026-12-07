import { IntegrationError } from '../errors.js';

const disabled = async () => {
  throw new IntegrationError('GMAIL_DISABLED', 'Gmail integration is disabled; transactional email uses Resend.');
};

// Retained only as a fail-closed compatibility stub. No Gmail API requests are made.
export function createGmailAdapter() {
  return {
    createDraft: disabled,
    getDraft: disabled,
    deleteDraft: disabled,
    listDrafts: disabled,
    draftRoundTripTest: disabled
  };
}

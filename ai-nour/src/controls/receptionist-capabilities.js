const PRODUCTION_CAPABILITIES = new Set([
  'inquiries', 'availability', 'booking', 'changes', 'calendar_writes', 'transactional_email',
  'reminders', 'appointment_recovery', 'owner_notifications', 'activity_summaries',
  'reconciliation', 'sheets_sync', 'privacy_deletion'
]);

export function productionCapabilityEnabled(config, capability) {
  if (config.appEnv !== 'production') return true;
  const activation = config.productionActivation;
  return Boolean(activation?.enabled && PRODUCTION_CAPABILITIES.has(capability)
    && activation.capabilities?.includes(capability));
}

export function receptionistCapabilityEnabled(config, capability, flagEnabled = true) {
  return Boolean(flagEnabled && productionCapabilityEnabled(config, capability));
}

export { PRODUCTION_CAPABILITIES };

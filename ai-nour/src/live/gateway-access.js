export function gatewayOwnerAllowed(config, ownerHash, now = Date.now()) {
  if (!ownerHash) return false;
  const { enabled, pilotOwnerHash, pilotUntil } = config.voiceGateway;
  return enabled || (pilotUntil > now && pilotOwnerHash === ownerHash);
}

export function gatewayUpgradeAllowed(config, now = Date.now()) {
  const { enabled, pilotOwnerHash, pilotUntil } = config.voiceGateway;
  return enabled || (Boolean(pilotOwnerHash) && pilotUntil > now);
}

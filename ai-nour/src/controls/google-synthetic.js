export function googleSyntheticWritesAllowed(config) {
  if (!config?.google?.allowSyntheticWrites) return false;
  return config.appEnv !== 'production' || Boolean(config.google.allowProductionSyntheticWrites);
}

export function isQuotaCloseReason(reason = '') {
  return /quota|billing|plan|exceeded|prepay|prepayment|credits?|depleted|payment required/i.test(String(reason || ''));
}

export function isPrepaymentDepleted(reason = '') {
  return /prepay|prepayment|credits?.*depleted|depleted.*credits?|payment required/i.test(String(reason || ''));
}

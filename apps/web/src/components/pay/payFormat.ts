export function formatCents(cents: number): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(Math.round(safe));
  return `${sign}$${(abs / 100).toFixed(2)}`;
}

export function formatStrategyLabel(strategy: string): string {
  switch (strategy) {
    case 'HOST_PAYS':
      return 'Host Pays';
    case 'EQUAL_SPLIT':
      return 'Equal Split';
    case 'ITEM_WISE':
      return 'Item-wise Split';
    default:
      return strategy;
  }
}

export function createClientIdempotencyKey(sessionId: string, userId: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `sim-${sessionId.slice(0, 8)}-${userId.slice(0, 8)}-${Date.now()}-${rand}`;
}

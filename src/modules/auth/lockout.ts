// Progressive login backoff: after 5 failures in 15 min the account/IP is locked with growing delays.
export const LOCKOUT = { windowMinutes: 15, freeAttempts: 5, baseLockSeconds: 30, maxLockSeconds: 3600 };

export function lockoutSeconds(recentFailures: number, lastFailureAt: Date | null, now = new Date()) {
  if (recentFailures < LOCKOUT.freeAttempts || !lastFailureAt) return 0;
  const lock = Math.min(LOCKOUT.baseLockSeconds * 2 ** (recentFailures - LOCKOUT.freeAttempts), LOCKOUT.maxLockSeconds);
  const remaining = Math.ceil(lock - (now.getTime() - lastFailureAt.getTime()) / 1000);
  return Math.max(0, remaining);
}

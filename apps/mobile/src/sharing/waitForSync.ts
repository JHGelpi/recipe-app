import type { AbstractPowerSyncDatabase } from '@powersync/web';

type Db = Pick<AbstractPowerSyncDatabase, 'currentStatus' | 'waitForFirstSync'>;

export const FIRST_SYNC_MS = 20_000;

/**
 * Whether this device has the household's recipes, waiting for the first sync
 * if not: just after sign-in the duplicate check (FR-14) would otherwise look
 * through an empty database. False after `timeoutMs`, or when `signal` aborts.
 */
export async function syncedBy(db: Db, signal: AbortSignal, timeoutMs = FIRST_SYNC_MS) {
  if (db.currentStatus.hasSynced) return true;
  const stop = new AbortController();
  const abort = () => stop.abort();
  signal.addEventListener('abort', abort);
  const timer = setTimeout(abort, timeoutMs);
  try {
    await db.waitForFirstSync(stop.signal);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
  return Boolean(db.currentStatus.hasSynced);
}

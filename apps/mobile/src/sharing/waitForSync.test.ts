import { describe, expect, it, vi } from 'vitest';
import { syncedBy } from './waitForSync';

/** A database that syncs only when told to; an abort ends the wait, as PowerSync's does. */
function fakeDb(hasSynced = false) {
  let finish: () => void = () => {};
  const status = { hasSynced };
  const db = {
    currentStatus: status,
    waitForFirstSync: vi.fn(
      (signal: AbortSignal) =>
        new Promise<void>((resolve) => {
          finish = resolve;
          signal.addEventListener('abort', () => resolve());
        }),
    ),
  };
  return {
    db: db as unknown as Parameters<typeof syncedBy>[0],
    waits: db.waitForFirstSync,
    sync: () => {
      status.hasSynced = true;
      finish();
    },
  };
}

describe('syncedBy (FR-27)', () => {
  it('answers at once when the device has synced before', async () => {
    const { db, waits } = fakeDb(true);
    expect(await syncedBy(db, new AbortController().signal)).toBe(true);
    expect(waits).not.toHaveBeenCalled();
  });

  it('waits for the first sync', async () => {
    const { db, sync } = fakeDb();
    const result = syncedBy(db, new AbortController().signal);
    sync();
    expect(await result).toBe(true);
  });

  it('gives up after the time limit', async () => {
    const { db } = fakeDb();
    expect(await syncedBy(db, new AbortController().signal, 5)).toBe(false);
  });

  it('gives up when the caller aborts', async () => {
    const { db } = fakeDb();
    const stop = new AbortController();
    const result = syncedBy(db, stop.signal);
    stop.abort();
    expect(await result).toBe(false);
  });
});

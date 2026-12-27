import { describe, expect, it } from 'vitest';
import {
  dismissReminder,
  importSaved,
  photosPicked,
  reminderDue,
  turnOffReminders,
  type CleanupStorage,
} from './cleanupReminder';

function memory(initial?: string): CleanupStorage {
  const items = new Map<string, string>();
  if (initial !== undefined) items.set('recipes.photoCleanup', initial);
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

describe('photo cleanup reminder (FR-50)', () => {
  it('is due for the recipe saved from photos picked on this device, until dismissed', () => {
    const storage = memory();
    photosPicked(storage, 'import-1');
    expect(reminderDue(storage, 'recipe-1')).toBe(false);
    importSaved(storage, 'import-1', 'recipe-1');
    expect(reminderDue(storage, 'recipe-1')).toBe(true);
    expect(reminderDue(storage, 'recipe-2')).toBe(false);
    dismissReminder(storage, 'recipe-1');
    expect(reminderDue(storage, 'recipe-1')).toBe(false);
  });

  it('is not due for an import whose photos came from another device', () => {
    const storage = memory();
    importSaved(storage, 'import-elsewhere', 'recipe-1');
    expect(reminderDue(storage, 'recipe-1')).toBe(false);
  });

  it('stays off once turned off', () => {
    const storage = memory();
    photosPicked(storage, 'import-1');
    importSaved(storage, 'import-1', 'recipe-1');
    turnOffReminders(storage);
    expect(reminderDue(storage, 'recipe-1')).toBe(false);
    photosPicked(storage, 'import-2');
    importSaved(storage, 'import-2', 'recipe-2');
    expect(reminderDue(storage, 'recipe-2')).toBe(false);
  });

  it('forgets the oldest imports that were never saved', () => {
    const storage = memory();
    for (let n = 0; n <= 20; n++) photosPicked(storage, `import-${n}`);
    importSaved(storage, 'import-0', 'recipe-0');
    importSaved(storage, 'import-20', 'recipe-20');
    expect(reminderDue(storage, 'recipe-0')).toBe(false);
    expect(reminderDue(storage, 'recipe-20')).toBe(true);
  });

  it('never throws on missing, damaged or full storage', () => {
    const full: CleanupStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    for (const storage of [undefined, memory('not json'), memory('null'), full]) {
      expect(() => photosPicked(storage, 'import-1')).not.toThrow();
      expect(() => importSaved(storage, 'import-1', 'recipe-1')).not.toThrow();
      expect(() => dismissReminder(storage, 'recipe-1')).not.toThrow();
    }
  });
});

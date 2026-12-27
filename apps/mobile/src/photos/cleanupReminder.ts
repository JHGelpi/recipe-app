/**
 * FR-50: after a photo import is saved, this device is reminded that the
 * originals can be deleted. A web app cannot delete from the photo library, so
 * it only says so. Kept in this device's storage, not synced: only the device
 * that picked the photos has any to delete.
 */
export type CleanupStorage = Pick<Storage, 'getItem' | 'setItem'> | undefined;

const KEY = 'recipes.photoCleanup';
/** Imports that are never saved would otherwise pile up. */
const KEEP = 20;

type State = {
  /** Photo imports whose photos were chosen on this device. */
  picked: string[];
  /** Recipes saved from those, not yet dismissed. */
  due: string[];
  off: boolean;
};

const ids = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

function read(storage: CleanupStorage): State {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? '{}') as Partial<State> | null;
    return { picked: ids(saved?.picked), due: ids(saved?.due), off: saved?.off === true };
  } catch {
    return { picked: [], due: [], off: false };
  }
}

function write(storage: CleanupStorage, state: State): void {
  try {
    storage?.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the reminder is a courtesy, never an error.
  }
}

export function photosPicked(storage: CleanupStorage, importId: string): void {
  const state = read(storage);
  if (state.off) return;
  write(storage, { ...state, picked: [...state.picked, importId].slice(-KEEP) });
}

export function importSaved(storage: CleanupStorage, importId: string, recipeId: string): void {
  const state = read(storage);
  if (state.off || !state.picked.includes(importId)) return;
  write(storage, {
    ...state,
    picked: state.picked.filter((id) => id !== importId),
    due: [...state.due, recipeId].slice(-KEEP),
  });
}

export function reminderDue(storage: CleanupStorage, recipeId: string): boolean {
  const state = read(storage);
  return !state.off && state.due.includes(recipeId);
}

export function dismissReminder(storage: CleanupStorage, recipeId: string): void {
  const state = read(storage);
  write(storage, { ...state, due: state.due.filter((id) => id !== recipeId) });
}

export function turnOffReminders(storage: CleanupStorage): void {
  write(storage, { picked: [], due: [], off: true });
}

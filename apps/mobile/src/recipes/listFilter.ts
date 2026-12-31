import { DEFAULT_RECIPE_SORT, type RecipeSort } from '@recipe-app/domain';
import { useSyncExternalStore } from 'react';

// The list's search and tag filter, shared by Recipes and Favorites so that
// switching tabs keeps it, as the one list with two tabs did.
// `tagText` is what is typed in the tag search bar; it filters nothing (FR-52).
export type ListFilter = { query: string; selected: string[]; tagText: string };

let filter: ListFilter = { query: '', selected: [], tagText: '' };
const listeners = new Set<() => void>();

export function getFilter(): ListFilter {
  return filter;
}

export function setFilter(next: Partial<ListFilter>): void {
  filter = { ...filter, ...next };
  listeners.forEach((listener) => listener());
}

export function subscribeFilter(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Selects a tag from the tag search bar and empties its text, ready for the next. */
export function addTag(tag: string): void {
  const selected = filter.selected.includes(tag) ? filter.selected : [...filter.selected, tag];
  setFilter({ selected, tagText: '' });
}

export function removeTag(tag: string): void {
  setFilter({ selected: filter.selected.filter((t) => t !== tag) });
}

export function clearFilter(): void {
  setFilter({ query: '', selected: [], tagText: '' });
}

export function useListFilter(): ListFilter {
  return useSyncExternalStore(subscribeFilter, getFilter, getFilter);
}

// FR-49: one sort for both tabs. Kept in memory only, so every open or reload
// starts at A–Z; clearing the filter leaves it alone.
let sort: RecipeSort = DEFAULT_RECIPE_SORT;

export function getSort(): RecipeSort {
  return sort;
}

export function setSort(next: RecipeSort): void {
  sort = next;
  listeners.forEach((listener) => listener());
}

export function useListSort(): RecipeSort {
  return useSyncExternalStore(subscribeFilter, getSort, getSort);
}

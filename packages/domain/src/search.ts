/** What search needs from a recipe. */
export type SearchSource = { id: string; title: string; ingredients: string[]; tags: string[] };

export type SearchEntry = {
  id: string;
  sortKey: string;
  text: { title: string; ingredients: string; tags: string };
  tags: string[];
};

type Field = keyof SearchEntry['text'];
const WEIGHT: Record<Field, number> = { title: 3, tags: 2, ingredients: 1 };
const FIELDS: Field[] = ['title', 'tags', 'ingredients'];

// Marks are stripped only from these scripts' letters; elsewhere (Japanese,
// Indic scripts) a mark changes the letter (bug batch spec §2).
const FOLDED = /([\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}])\p{M}+/gu;

/**
 * Lowercase, compatibility forms folded (ligatures, full-width letters, ß),
 * Latin/Greek/Cyrillic accents removed, whitespace collapsed: applied to
 * recipes and queries alike.
 */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(FOLDED, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * One entry per recipe. Ingredient lines and tags are joined with a newline,
 * so a word never matches across two of them. Rebuilt only when recipes change.
 */
export function buildSearchIndex(recipes: SearchSource[]): SearchEntry[] {
  return recipes.map((recipe) => ({
    id: recipe.id,
    sortKey: normalizeSearchText(recipe.title),
    text: {
      title: normalizeSearchText(recipe.title),
      ingredients: recipe.ingredients.map(normalizeSearchText).join('\n'),
      tags: recipe.tags.map(normalizeSearchText).join('\n'),
    },
    tags: recipe.tags,
  }));
}

function wordsOf(query: string): string[] {
  return [
    ...new Set(
      normalizeSearchText(query)
        .split(' ')
        .filter((word) => word !== ''),
    ),
  ];
}

// A word starts after a space, punctuation, a digit or a symbol ("2cups", "½cup").
const BOUNDARY = /[\s\p{P}\p{N}\p{S}]/u;

function startsWord(text: string, at: number): boolean {
  return at === 0 || BOUNDARY.test(text[at - 1] ?? '');
}

/** The best score this word earns in any field; 0 when it is in none. */
function wordScore(entry: SearchEntry, word: string): number {
  let best = 0;
  for (const field of FIELDS) {
    const text = entry.text[field];
    let at = text.indexOf(word);
    if (at < 0) continue;
    let atStart = false;
    while (at >= 0 && !atStart) {
      atStart = startsWord(text, at);
      at = text.indexOf(word, at + 1);
    }
    best = Math.max(best, WEIGHT[field] + (atStart ? 1 : 0));
  }
  return best;
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Ids of the recipes matching every word (as plain-text substrings) and every
 * selected tag (exactly), best first. No words: everything, alphabetically.
 */
export function searchRecipes(
  index: SearchEntry[],
  query: string,
  selectedTags: string[],
): string[] {
  const words = wordsOf(query);
  const matches: { entry: SearchEntry; score: number }[] = [];
  for (const entry of index) {
    if (!selectedTags.every((tag) => entry.tags.includes(tag))) continue;
    let score = 0;
    let matched = true;
    for (const word of words) {
      const points = wordScore(entry, word);
      if (points === 0) {
        matched = false;
        break;
      }
      score += points;
    }
    if (matched) matches.push({ entry, score });
  }
  matches.sort(
    (a, b) =>
      b.score - a.score ||
      compare(a.entry.sortKey, b.entry.sortKey) ||
      compare(a.entry.id, b.entry.id),
  );
  return matches.map((match) => match.entry.id);
}

/**
 * FR-52: the tags to offer in the tag search bar, alphabetically. `recipes` are
 * the current results (tab, search text and selected tags applied), so every
 * tag offered leaves at least one of them. `typed` matches anywhere in a name,
 * ignoring case and accents; empty offers them all.
 */
export function suggestTags(
  recipes: readonly { tags: string[] }[],
  selectedTags: string[],
  typed: string,
): string[] {
  const selected = new Set(selectedTags);
  const names = new Set<string>();
  for (const recipe of recipes) {
    for (const tag of recipe.tags) if (!selected.has(tag)) names.add(tag);
  }
  const needle = normalizeSearchText(typed);
  return [...names]
    .map((tag) => ({ tag, key: normalizeSearchText(tag) }))
    .filter(({ key }) => key.includes(needle))
    .sort((a, b) => compare(a.key, b.key) || compare(a.tag, b.tag))
    .map(({ tag }) => tag);
}

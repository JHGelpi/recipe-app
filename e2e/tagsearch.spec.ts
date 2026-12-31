import { expect, test, type Page } from './fixtures';
import { createRecipe, freshEmail, signIn, unique, type RecipeInput } from './helpers';

// FR-52: the "Search by tag" bar.

async function add(page: Page, input: RecipeInput): Promise<void> {
  await createRecipe(page, input);
  await page.getByRole('link', { name: 'All recipes' }).click();
  // Wait for the list, or the next recipe is started on the screen being left.
  await expect(page.getByRole('heading', { name: 'Recipes', level: 1 })).toBeVisible();
}

async function kitchen(page: Page): Promise<void> {
  await signIn(page, freshEmail('tagsearch'));
  await add(page, { title: 'Chicken Tikka', tags: 'dinner, spicy' });
  await add(page, { title: 'Fried rice', tags: 'dinner, quick' });
  await add(page, { title: 'Overnight oats', tags: 'breakfast' });
}

const bar = (page: Page) => page.getByRole('combobox', { name: 'Search by tag' });
const options = (page: Page) => page.getByRole('option');
const remove = (page: Page, tag: string) =>
  page.getByRole('button', { name: `Remove tag ${tag}`, exact: true });
const row = (page: Page, title: string) => page.getByText(title, { exact: true });

test('typing offers matching tags, and each choice narrows the list @firefox', async ({ page }) => {
  await kitchen(page);
  await bar(page).click();
  await expect(options(page)).toHaveText(['breakfast', 'dinner', 'quick', 'spicy']);

  await bar(page).fill('ICK');
  await expect(options(page)).toHaveText(['quick']);
  // Typed text filters nothing until a tag is chosen.
  await expect(row(page, 'Overnight oats')).toBeVisible();

  await options(page).first().click();
  await expect(bar(page)).toBeFocused();
  await expect(bar(page)).toHaveValue('');
  await expect(remove(page, 'quick')).toBeVisible();
  await expect(page.getByText('1 recipe', { exact: true })).toBeVisible();
  await expect(row(page, 'Overnight oats')).toHaveCount(0);
  // Only tags that would leave a recipe are offered.
  await expect(options(page)).toHaveText(['dinner']);

  await options(page).first().click();
  await expect(page.getByText('No tags match')).toBeVisible();
  await remove(page, 'quick').click();
  await expect(remove(page, 'dinner')).toBeVisible();
  await expect(page.getByText('2 recipes')).toBeVisible();
});

test('the keyboard moves, selects and closes (NFR-11) @firefox', async ({ page }) => {
  await kitchen(page);
  await bar(page).focus();
  await expect(bar(page)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', { selected: true })).toHaveText('dinner');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('option', { selected: true })).toHaveText('spicy');
  await page.keyboard.press('Enter');
  await expect(remove(page, 'spicy')).toBeVisible();
  await expect(bar(page)).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  // Typing opens it again, and Enter takes the first match.
  await page.keyboard.type('din');
  await page.keyboard.press('Enter');
  await expect(remove(page, 'dinner')).toBeVisible();

  await remove(page, 'spicy').focus();
  await page.keyboard.press('Enter');
  await expect(remove(page, 'spicy')).toHaveCount(0);
  await expect(bar(page)).toBeFocused();
});

test('tags combine with search text, carry to Favorites, and Clear search empties all', async ({
  page,
}) => {
  await kitchen(page);
  await page.getByLabel('Search recipes').fill('rice');
  await bar(page).click();
  await expect(options(page)).toHaveText(['dinner', 'quick']);
  await page.getByRole('option', { name: 'quick', exact: true }).click();

  await page.getByRole('link', { name: 'Favorites', exact: true }).click();
  await expect(remove(page, 'quick')).toBeVisible();
  await expect(page.getByText('No recipes match')).toBeVisible();
  await bar(page).fill('zzz');
  await expect(page.getByText('No tags match')).toBeVisible();

  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(page.getByLabel('Search recipes')).toHaveValue('');
  await expect(remove(page, 'quick')).toHaveCount(0);
  // No favorites, so no tags: the bar goes too.
  await expect(bar(page)).toHaveCount(0);
  await page.getByRole('link', { name: 'Recipes', exact: true }).click();
  await expect(bar(page)).toHaveValue('');
});

test('tags can be chosen offline', async ({ page }) => {
  await kitchen(page);
  await page.context().setOffline(true);
  await bar(page).fill('break');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Overnight oats')).toBeVisible();
  await expect(row(page, 'Fried rice')).toHaveCount(0);
});

test.describe('at phone width with little height, as with a keyboard up', () => {
  test.use({ viewport: { width: 390, height: 500 }, hasTouch: true });

  test('the long list stays on screen and scrolls to its last tag', async ({ page }) => {
    const many = Array.from({ length: 14 }, (_, i) => `tagnumber${i}`).join(', ');
    await signIn(page, freshEmail('tagmany'));
    await add(page, { title: unique('Many tags'), tags: many });
    await bar(page).tap();
    const list = page.getByRole('listbox');
    await expect(list).toBeInViewport({ ratio: 1 });
    const tabs = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
    const shown = (await list.boundingBox())!;
    expect(shown.y + shown.height).toBeLessThanOrEqual(tabs.y);
    // Tags sort as text, so tagnumber9 is the last one.
    const last = page.getByRole('option', { name: 'tagnumber9', exact: true });
    await expect(last).not.toBeInViewport();
    await last.scrollIntoViewIfNeeded();
    await last.tap();
    await expect(remove(page, 'tagnumber9')).toBeVisible();
    await expect(bar(page)).toBeFocused();
  });
});

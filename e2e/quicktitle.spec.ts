import { expect, test } from './fixtures';
import { freshEmail, signIn } from './helpers';

test('typing into Title right after New recipe keeps every letter @firefox', async ({ page }) => {
  await signIn(page, freshEmail('quicktitle'));
  await page.getByRole('button', { name: /^Add a recipe/ }).click();
  await page.getByRole('button', { name: 'New recipe' }).click();
  const title = page.getByLabel('Title', { exact: true });
  await title.click();
  await page.keyboard.type('Quick');
  await expect(title).toHaveValue('Quick');
});

import { expect, test } from '@playwright/test';

test.describe('dev-app builder', () => {
  test('opens the builder page', async ({ page }) => {
    await page.goto('/builder');

    await expect(page.getByRole('tab', { name: 'Builder' })).toBeVisible();
    await expect(page.getByPlaceholder('Search elements in library')).toBeVisible();
  });
});

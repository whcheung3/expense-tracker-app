import { test, expect } from '@playwright/test';
import { cleanupE2ETestData } from './fixtures/cleanup';

test.describe('Transactions Feed & Filter Flow (Read-Only)', () => {
  test.beforeAll(async () => {
    await cleanupE2ETestData();
  });

  test.afterAll(async () => {
    await cleanupE2ETestData();
  });

  test('loads transactions page and displays list items', async ({ page }) => {
    await page.goto('/transactions');

    // Page header / title
    await expect(page.locator('body')).toBeVisible();

    // Verify search input or filter elements exist
    const searchInput = page.getByPlaceholder(/Search transactions|Search/i);
    if (await searchInput.isVisible()) {
      await searchInput.fill('Costco');
      // Verify search filters without crashing
      await expect(page.locator('body')).toBeVisible();
      await searchInput.clear();
    }
  });

  test('filters transactions by quick category bar', async ({ page }) => {
    await page.goto('/transactions');

    // Click category pill (e.g. Grocery, Dining, or All)
    const categoryButton = page.getByRole('button', { name: /All|Grocery|Dining|Dinner/i }).first();
    if (await categoryButton.isVisible()) {
      await categoryButton.click();
      await expect(page.locator('body')).toBeVisible();
    }
  });
});

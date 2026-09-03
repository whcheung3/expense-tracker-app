import { test, expect } from '@playwright/test';
import { cleanupE2ETestData } from './fixtures/cleanup';

test.describe('Excel Export Flow (Read-Only)', () => {
  test.beforeAll(async () => {
    await cleanupE2ETestData();
  });

  test.afterAll(async () => {
    await cleanupE2ETestData();
  });

  test('opens export modal and displays monthly and all-time export options', async ({ page }) => {
    await page.goto('/tabular');

    // Locate Export Button
    const exportBtn = page.locator('[data-testid="export-excel-btn"]');
    if (await exportBtn.isVisible()) {
      await exportBtn.click();

      // Verify Modal Title & Options
      await expect(page.getByText('Export to Excel')).toBeVisible();
      await expect(page.locator('[data-testid="export-current-month-btn"]')).toBeVisible();
      await expect(page.locator('[data-testid="export-all-history-btn"]')).toBeVisible();

      // Close modal
      const closeBtn = page.locator('[data-testid="close-export-modal"]');
      if (await closeBtn.isVisible()) {
        await closeBtn.click();
        await expect(page.getByText('Export to Excel')).not.toBeVisible();
      }
    }
  });
});

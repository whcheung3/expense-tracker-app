import { test, expect } from '@playwright/test';
import { cleanupE2ETestData } from './fixtures/cleanup';

test.describe('Tabular Spreadsheet View (Read-Only)', () => {
  test.beforeAll(async () => {
    await cleanupE2ETestData();
  });

  test.afterAll(async () => {
    await cleanupE2ETestData();
  });

  test('loads tabular spreadsheet view and renders grid headers', async ({ page }) => {
    await page.goto('/tabular');

    // Verify Tabular page rendered
    await expect(page.locator('body')).toBeVisible();

    // Verify spreadsheet column headers
    await expect(page.getByText('Date', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Category', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Item', { exact: false }).first()).toBeVisible();
  });

  test('displays summary calculations at the bottom of the table', async ({ page }) => {
    await page.goto('/tabular');

    // Verify TOTAL or summary label exists
    const totalRow = page.locator('text=/TOTAL|SETTLEMENT/i').first();
    await expect(totalRow).toBeVisible();
  });
});

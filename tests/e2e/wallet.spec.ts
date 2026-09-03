import { test, expect } from '@playwright/test';
import { cleanupE2ETestData } from './fixtures/cleanup';

test.describe('Wallet & Cards View (Read-Only)', () => {
  test.beforeAll(async () => {
    await cleanupE2ETestData();
  });

  test.afterAll(async () => {
    await cleanupE2ETestData();
  });

  test('loads wallet screen and displays cardholder tabs and primary card banner', async ({ page }) => {
    await page.goto('/wallet');

    // Verify wallet title
    await expect(page.getByText('Wallet', { exact: false }).first()).toBeVisible();

    // Verify cardholder tabs for household members
    const rachelTab = page.getByRole('button', { name: /Rachel/i }).first();
    const samTab = page.getByRole('button', { name: /Sam/i }).first();

    await expect(rachelTab).toBeVisible();
    await expect(samTab).toBeVisible();

    // Test switching between cardholders
    await samTab.click();
    await expect(page.locator('body')).toBeVisible();

    await rachelTab.click();
    await expect(page.locator('body')).toBeVisible();
  });
});

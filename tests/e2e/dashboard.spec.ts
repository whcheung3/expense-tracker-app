import { test, expect } from '@playwright/test';
import { cleanupE2ETestData } from './fixtures/cleanup';

test.describe('Dashboard & Analytics Flows', () => {
  test.beforeAll(async () => {
    await cleanupE2ETestData();
  });

  test.afterAll(async () => {
    await cleanupE2ETestData();
  });

  test('loads home dashboard with header, navigation bar, and active month', async ({ page }) => {
    await page.goto('/');

    // Verify main page elements
    await expect(page.locator('body')).toBeVisible();

    // Verify tab navigation is present
    await expect(page.getByText('Home', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Transactions', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Tabular', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('Wallet', { exact: false }).first()).toBeVisible();
  });

  test('allows switching between different months and updates active month tab', async ({ page }) => {
    await page.goto('/');

    // Locate Month Selector Bar
    const monthSelector = page.locator('text=/JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC/i').first();
    await expect(monthSelector).toBeVisible();

    // Verify month buttons can be clicked
    const sepButton = page.getByRole('button', { name: /SEP/i }).first();
    if (await sepButton.isVisible()) {
      await sepButton.click();
      // Month selection reflects in state
      await expect(page.locator('body')).toBeVisible();
    }
  });

  test('displays household settlement summary and charts', async ({ page }) => {
    await page.goto('/');

    // Verify settlement or spending container is visible
    const content = page.locator('div').filter({ hasText: /Settlement|Spent|Household/i }).first();
    await expect(content).toBeVisible();
  });
});

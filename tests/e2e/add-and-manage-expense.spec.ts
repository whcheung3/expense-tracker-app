import { test, expect } from '@playwright/test';
import { cleanupE2ETestData, TEST_TXN_PREFIX } from './fixtures/cleanup';

test.describe('Add & Manage Expense Flow', () => {
  test.beforeEach(async () => {
    await cleanupE2ETestData();
  });

  test.afterEach(async () => {
    await cleanupE2ETestData();
  });

  test('creates a test expense with custom details and automatically cleans up after test', async ({
    page,
  }) => {
    const testItemName = `${TEST_TXN_PREFIX} Automation Verification`;

    // 1. Navigate to Add Expense Screen
    await page.goto('/add');

    // 2. Fill Item Name
    const itemInput = page.locator('[data-testid="smart-item-input"]');
    await expect(itemInput).toBeVisible();
    await itemInput.fill(testItemName);

    // 3. Fill Amount
    const amountInput = page.locator('[data-testid="amount-input"]');
    await expect(amountInput).toBeVisible();
    await amountInput.fill('65.00');

    // 4. Ensure Category is selected (wait for categories to load)
    const categoryPill = page.locator('[data-testid^="category-pill-"]').first();
    await expect(categoryPill).toBeVisible({ timeout: 10000 });
    await categoryPill.click();

    // 5. Submit Form
    const saveButton = page.locator('[data-testid="save-expense"]');
    await expect(saveButton).toBeVisible();
    await saveButton.click();

    // 6. Verify redirect to Transactions screen
    await page.waitForURL('**/transactions', { timeout: 10000 });

    // 7. Verify the newly created item appears in the UI
    const createdItem = page.locator(`text=${testItemName}`).first();
    await expect(createdItem).toBeVisible({ timeout: 10000 });
  });
});

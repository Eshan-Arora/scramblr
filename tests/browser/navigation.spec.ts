import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

test('sign-in accepts the first tap after leaving the mobile drawer', async ({ page }) => {
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Open sidebar' });
  await menu.tap();
  await page.getByRole('navigation').getByRole('button', { name: 'Sign in' }).tap();

  const dialog = page.getByRole('dialog', { name: 'Sign in' });
  const email = dialog.getByRole('textbox', { name: 'Email' });
  await email.tap();
  await expect(email).toBeFocused();
  await page.keyboard.type('solver@example.test');
  await dialog.getByRole('button', { name: 'Use password' }).tap();
  await expect(dialog.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(email).toHaveValue('solver@example.test');
  await dialog.getByRole('button', { name: 'Close account' }).tap();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeFocused();
});

test('sign-in stays reachable in a short landscape drawer', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open sidebar' }).tap();
  await page.getByRole('button', { name: 'Sign in' }).tap();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('mobile navigation releases the previous overlay for keyboard and touch', async ({ page }) => {
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Timer input' }).tap();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Control+b');
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(drawer).toBeVisible();
  await expect(page.locator('[data-popover-content]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

  await page.getByRole('button', { name: 'Open sidebar' }).tap();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('combobox', { name: 'Switch page' })).toBeFocused();
  await page.getByRole('option', { name: 'Positions' }).tap();
  await expect(page.getByLabel('Type a letter')).toBeFocused();
  await expect(drawer).toBeHidden();
});

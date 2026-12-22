import { expect, test } from '@playwright/test';

test('first 3-Style visit and progress survive an offline launch', async ({ page, context }) => {
  await page.goto('/#settings');
  const toggle = page.getByRole('switch', { name: '3-Style trainer' });
  await toggle.check();
  await expect(page.getByRole('navigation').getByText('3-Style')).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.close();

  await context.setOffline(true);
  const app = await context.newPage();
  await app.goto('/#three-style');
  const trainer = app.getByRole('region', { name: '3-Style' });
  await expect(app.getByRole('button', { name: 'Reveal DG' })).toBeVisible();
  await app.keyboard.press('Space');
  await app.keyboard.press('1');
  await expect(app.getByRole('button', { name: 'Change' })).toBeVisible();
  await app.keyboard.press('g');
  await expect(trainer.getByText('1 / 6', { exact: true })).toBeVisible();
  await app.reload();
  await expect(trainer.getByText('1 / 6', { exact: true })).toBeVisible();
  await expect(app.getByRole('button', { name: 'Reveal DP' })).toBeVisible();

  await app.goto('/?offline=1');
  await expect(app.getByRole('img', { name: '3×3 scramble diagram' }).locator('svg')).toBeVisible();
  await expect(app.getByRole('button', { name: /Copy 3×3 scramble/ })).toBeEnabled();
});

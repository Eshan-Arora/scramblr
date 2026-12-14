import { expect, test } from '@playwright/test';

test.use({ hasTouch: true });

test('switching sessions never renders the new ledger with the previous averages or bests', async ({ page }) => {
  await page.addInitScript(() => {
    const prefix = 'scramblr.sessions.v1.';
    function seed(id: string, eventId: string, scores: number[]) {
      localStorage.setItem(prefix + 'session.' + id, JSON.stringify({ id, name: id, eventId, used: 1 }));
      scores.forEach((timeMs, index) => {
        const at = scores.length - index;
        const solve = { id: id + at, sessionId: id, at, timeMs, eventId, scramble: 'R' };
        localStorage.setItem(prefix + 'solve.' + solve.id, JSON.stringify(solve));
      });
    }
    seed('Blind', '333bf', [...Array(12).fill(37430), 23850]);
    seed('3x3', '333', [8960, 12290, 9060, 8880, 11910]);
    seed('Empty', '333', []);
    localStorage.setItem(prefix + 'active', 'Blind');
  });
  await page.goto('/');
  const table = page.getByRole('table', { name: 'Session statistics' });
  await expect(table).toContainText('23.85');

  // An eventual assertion misses the mixed state while a worker is starting.
  const firstRender = await page.evaluateHandle(() => {
    const result: string[] = [];
    const observer = new MutationObserver(() => {
      if (document.querySelector('.history summary b')?.textContent !== '8.96') return;
      result.push(...Array.from(document.querySelectorAll('.stats tbody td, .mobile-average strong'),
        cell => cell.textContent ?? ''));
      observer.disconnect();
    });
    observer.observe(document.querySelector('main')!, { childList: true, characterData: true, subtree: true });
    return result;
  });
  await page.keyboard.press('s');
  await page.getByRole('button', { name: '3x3', exact: true }).click();
  await expect(page.locator('.history summary b').first()).toHaveText('8.96');
  expect(await firstRender.jsonValue()).toEqual(['9.98', '8.96', '9.98', '8.88', '9.98']);
  await expect(table.getByRole('columnheader')).toHaveText(['Solve', 'ao5']);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel('Current average of five')).toContainText('9.98');
  await page.getByRole('button', { name: 'Sessions: 3x3' }).tap();
  await page.getByRole('button', { name: 'Empty', exact: true }).tap();
  await expect(page.getByLabel('Current average of five')).toContainText('—');
  await page.keyboard.press('s');
  await page.getByRole('button', { name: 'Blind', exact: true }).click();
  await expect(page.getByLabel('Current average of five')).toContainText('37.43');
});

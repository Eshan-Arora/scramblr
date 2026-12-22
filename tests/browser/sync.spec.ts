import { test, expect, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';

test('two offline devices add solves to the same session and converge after reconnecting', async ({ browser, baseURL }) => {
  const email = 'solver@example.test';
  let signInUrl = '';
  const mailbox = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const message = JSON.parse(body);
    if (message.to === email) signInUrl = message.text.split('\n\n')[1];
    res.end();
  });
  mailbox.listen(18794, '127.0.0.1');
  await once(mailbox, 'listening');
  const laptop = await browser.newContext({ baseURL });
  const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  const ledger = (page: Page) => page.locator('.history summary');
  async function solve(page: Page, count: number) {
    await expect(page.locator('.timer-page .scramble')).toBeEnabled();
    await page.keyboard.down('Space');
    await expect(page.locator('.timer-page .ready')).toBeVisible();
    await page.keyboard.up('Space');
    await expect(page.getByLabel('Stop timer')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(ledger(page)).toHaveCount(count);
  }
  async function login(page: Page) {
    signInUrl = '';
    const response = await page.request.post('/api/auth/sign-in/magic-link', {
      headers: { Origin: baseURL! }, data: { email, callbackURL: baseURL },
    });
    expect(response.ok()).toBeTruthy();
    await expect.poll(() => signInUrl).toContain('/magic-link/verify?');
    await page.goto(signInUrl);
    await expect(page.getByRole('button', { name: /^Sessions:/ })).toBeAttached();
  }
  try {
    const a = await laptop.newPage();
    await a.goto('/');
    await solve(a, 1);
    await login(a);
    await expect(ledger(a)).toHaveCount(1);
    const b = await phone.newPage();
    await login(b);
    await expect(ledger(b)).toHaveCount(1);
    await b.evaluate(async () => { await navigator.serviceWorker.ready; });
    await b.close();
    await Promise.all([laptop.setOffline(true), phone.setOffline(true)]);
    const reopened = await phone.newPage();
    await reopened.goto('/');
    await expect(ledger(reopened)).toHaveCount(1);
    await solve(a, 2);
    await solve(reopened, 2);
    await laptop.setOffline(false);
    // Wait for the laptop's queued write to reach D1 before reconnecting the phone.
    const owner = (await (await a.request.get('/api/auth/get-session')).json()).user.id;
    await expect.poll(async () => {
      const response = await a.request.get('/api/sync', { headers: { 'X-Scramblr-Owner': owner } });
      return (await response.json()).rows.filter(row => row.kind === 'solve').length;
    }).toBe(2);
    await phone.setOffline(false);
    await expect(ledger(reopened)).toHaveCount(3);
    await a.reload();
    await expect(ledger(a)).toHaveCount(3);
    expect(await ledger(a).allTextContents()).toEqual(await ledger(reopened).allTextContents());
  } finally {
    await Promise.all([laptop.close(), phone.close()]);
    mailbox.close();
  }
});

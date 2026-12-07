import assert from 'node:assert/strict';
import test from 'node:test';
import { emails, footer, sendEmail } from '../worker/email.ts';

test('account emails send the reviewed copy and action URL through the Worker binding', async () => {
  const sent: unknown[] = [];
  const env = {
    APP_ORIGIN: 'https://scramblr.example',
    EMAIL_FROM: 'accounts@scramblr.example',
    EMAIL: { send: async (message: unknown) => { sent.push(message); } },
  };
  for (const kind of ['link', 'verify', 'reset'] as const) {
    const url = env.APP_ORIGIN + '/' + kind;
    await sendEmail(env, 'solver@example.org', url, kind);
    assert.deepEqual(sent.pop(), {
      from: { name: 'Scramblr', email: env.EMAIL_FROM }, to: 'solver@example.org', subject: emails[kind].subject,
      text: [emails[kind].intro, url, footer].join('\n\n'),
    });
  }
});

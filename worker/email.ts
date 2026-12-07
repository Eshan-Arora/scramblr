export const emails = {
  link: { subject: 'Sign in to Scramblr', intro: 'Open this link on the device you want to sign in to.' },
  verify: {
    subject: 'Verify your Scramblr email',
    intro: 'Open this link to verify your email and finish creating your account.',
  },
  reset: { subject: 'Reset your Scramblr password', intro: 'Open this link to choose a new password.' },
};
export const footer = 'If you didn’t request this email, you can ignore it.';
export type MailConfig = {
  EMAIL_FROM: string;
  APP_ORIGIN: string;
  EMAIL: SendEmail;
  LOCAL_MAILBOX?: string;
  LOCAL_MAILBOX_PORT?: string;
};
export async function sendEmail(env: MailConfig, to: string, url: string, kind: keyof typeof emails) {
  const { subject, intro } = emails[kind];
  const text = [intro, url, footer].join('\n\n');
  const local = env.LOCAL_MAILBOX === '1' && new URL(env.APP_ORIGIN).hostname === 'localhost';
  const message = { from: { name: 'Scramblr', email: env.EMAIL_FROM }, to, subject, text };
  if (local) {
    const response = await fetch(`http://127.0.0.1:${Number(env.LOCAL_MAILBOX_PORT ?? 8794)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw new Error('Local email delivery failed');
    return;
  }
  await env.EMAIL.send(message);
}

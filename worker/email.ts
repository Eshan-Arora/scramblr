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
  BREVO_API_KEY?: string;
  RESEND_API_KEY?: string;
  LOCAL_MAILBOX?: string;
};
export async function sendEmail(env: MailConfig, to: string, url: string, kind: keyof typeof emails) {
  const { subject, intro } = emails[kind];
  const text = [intro, url, footer].join('\n\n');
  const local = env.LOCAL_MAILBOX === '1' && new URL(env.APP_ORIGIN).hostname === 'localhost';
  let response: Response;
  if (env.BREVO_API_KEY && !local) {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { email: env.EMAIL_FROM, name: 'Scramblr' },
        to: [{ email: to }],
        subject,
        textContent: text,
      }),
    });
  } else {
    if (!local && !env.RESEND_API_KEY) throw new Error('Email sender is unconfigured');
    response = await fetch(local ? 'http://127.0.0.1:8794' : 'https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: local ? '' : 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, text }),
    });
  }
  if (!response.ok) throw new Error('Email delivery failed');
}

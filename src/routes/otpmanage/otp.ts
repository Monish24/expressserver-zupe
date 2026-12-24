import { randomInt } from 'node:crypto';
import type { Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import { markEmailVerified, saveEmailCode, takeEmailCodeAttempt } from '../../database';
import { HttpError } from '../../errors';
import type { SendMail } from '../../mail';
import { newToken, sha256 } from '../../security';
import { setCookie } from '../../session';
import { email, text } from '../../validate';

export const VERIFIED_COOKIE = 'zupe_verified_email';

const TEN_MINUTES = 10 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export function otp(app: Express, mail: SendMail | null) {
  const message = { error: 'Too many codes were sent. Please try again in an hour.' };
  const perVisitor = rateLimit({ windowMs: ONE_HOUR, limit: 20, message });
  const perEmail = rateLimit({
    windowMs: ONE_HOUR,
    limit: 5,
    message,
    keyGenerator: (req) => email(req.body),
  });

  app.post('/auth/otp/send', perVisitor, perEmail, async (req, res) => {
    const address = email(req.body);
    if (!mail) {
      res.json({ required: false });
      return;
    }

    const code = randomInt(1_000_000).toString().padStart(6, '0');
    await saveEmailCode(address, sha256(code), new Date(Date.now() + TEN_MINUTES));
    try {
      await mail(
        address,
        'Your Zupe code',
        `Use this code to verify your email with Zupe: ${code}\n\nIt works for 10 minutes. If you didn't ask for it, you can ignore this email.`,
      );
    } catch (error) {
      console.error('Could not send a sign-up code:', error);
      throw new HttpError(502, 'We could not send the email. Please try again.');
    }
    res.json({ required: true });
  });

  app.post('/auth/otp/verify', async (req, res) => {
    const address = email(req.body);
    if (!mail) {
      res.json({ valid: true });
      return;
    }

    const code = text(req.body, 'code', 'Code', 20);
    const saved = await takeEmailCodeAttempt(address);
    const valid = Boolean(
      saved && saved.attempts <= MAX_ATTEMPTS && saved.codeHash === sha256(code),
    );
    if (valid) {
      const token = newToken();
      await markEmailVerified(address, sha256(token), new Date(Date.now() + ONE_HOUR));
      setCookie(res, VERIFIED_COOKIE, token, ONE_HOUR);
    }
    res.json({ valid });
  });
}

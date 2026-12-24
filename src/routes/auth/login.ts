import type { Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import { findUserByEmail } from '../../database';
import { HttpError } from '../../errors';
import { checkPassword, hashPassword } from '../../security';
import { currentUser, endSession, startSession } from '../../session';
import { email, password } from '../../validate';
import { userReply } from './user-reply';

export function loginApi(app: Express) {
  const tooManyTries = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    skipSuccessfulRequests: true,
    message: { error: 'Too many wrong tries. Please wait 15 minutes.' },
  });

  // Compared against when the email is unknown, so both cases take equally long
  // and the reply doesn't give away who has an account.
  const nobody = hashPassword('nobody');

  app.post('/auth/login', tooManyTries, async (req, res) => {
    const user = await findUserByEmail(email(req.body));
    const correct = await checkPassword(password(req.body), user?.passwordHash ?? (await nobody));
    if (!user || !correct) throw new HttpError(401, 'Wrong email or password.');

    await startSession(res, user.uid);
    res.json(await userReply(user));
  });

  app.post('/auth/logout', async (req, res) => {
    await endSession(req, res);
    res.sendStatus(204);
  });

  app.get('/auth/me', async (req, res) => {
    res.json(await userReply(await currentUser(req)));
  });
}

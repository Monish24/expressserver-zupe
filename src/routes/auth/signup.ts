import type { Express } from 'express';
import { deleteEmailCode, findUserByEmail, isEmailVerified, saveUser } from '../../database';
import { HttpError } from '../../errors';
import { hashPassword, sha256 } from '../../security';
import { clearCookie, readCookie, startSession } from '../../session';
import { birthday, email, optionalText, password, text } from '../../validate';
import { VERIFIED_COOKIE } from '../otpmanage/otp';
import { userReply } from './user-reply';

const EMAIL_IN_USE = 'There is already an account with this email.';

export function signupApi(app: Express, emailCodeRequired: boolean) {
  app.post('/auth/signup', async (req, res) => {
    const details = {
      fullname: text(req.body, 'fullname', 'Name', 100),
      email: email(req.body),
      birthday: birthday(req.body),
      gender: optionalText(req.body, 'gender', 'Gender', 50),
    };
    const newPassword = password(req.body);
    if (newPassword.length < 8) {
      throw new HttpError(400, 'Please use a password with at least 8 characters.');
    }

    const token = readCookie(req, VERIFIED_COOKIE);
    const emailVerified = Boolean(token && (await isEmailVerified(details.email, sha256(token))));
    if (emailCodeRequired && !emailVerified) {
      throw new HttpError(403, 'Please confirm your email with the code we sent first.');
    }

    if (await findUserByEmail(details.email)) throw new HttpError(409, EMAIL_IN_USE);
    const passwordHash = await hashPassword(newPassword);
    const user = await saveUser({ ...details, emailVerified, passwordHash });
    if (!user) throw new HttpError(409, EMAIL_IN_USE);

    await deleteEmailCode(user.email);
    if (token) clearCookie(res, VERIFIED_COOKIE);
    await startSession(res, user.uid);
    res.status(201).json(await userReply(user));
  });
}

import type { CookieOptions, Request, Response } from 'express';
import { config } from './config';
import { deleteSession, findSessionUser, saveSession } from './database';
import type { User } from './database/models/user';
import { HttpError } from './errors';
import { newToken, sha256 } from './security';

const SESSION_COOKIE = 'zupe_session';
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.production,
  path: '/',
};

export function setCookie(res: Response, name: string, value: string, maxAge: number) {
  res.cookie(name, value, { ...cookieOptions, maxAge });
}

export function clearCookie(res: Response, name: string) {
  res.clearCookie(name, cookieOptions);
}

export function readCookie(req: Request, name: string) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, value] = part.trim().split('=');
    if (key === name) return value;
  }
  return undefined;
}

export async function startSession(res: Response, uid: string) {
  const token = newToken();
  // Only the hash is stored, so a copy of the database can't be used to log in.
  await saveSession(sha256(token), uid, new Date(Date.now() + THIRTY_DAYS));
  setCookie(res, SESSION_COOKIE, token, THIRTY_DAYS);
}

export async function endSession(req: Request, res: Response) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await deleteSession(sha256(token));
  clearCookie(res, SESSION_COOKIE);
}

/** The person making this request. Stops the request with a 401 if nobody is logged in. */
export async function currentUser(req: Request): Promise<User> {
  const token = readCookie(req, SESSION_COOKIE);
  const user = token ? await findSessionUser(sha256(token)) : null;
  if (!user) throw new HttpError(401, 'Please log in first.');
  return user;
}

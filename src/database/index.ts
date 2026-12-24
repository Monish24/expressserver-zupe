import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { DataSource, LessThan, MoreThan } from 'typeorm';
import { config } from '../config';
import { CachedLookup } from './models/cached-lookup';
import { EmailCode } from './models/email-code';
import { Preferences } from './models/preferences';
import { Session } from './models/session';
import { LibrarySong } from './models/user-library';
import { User } from './models/user';

const entities = [User, Preferences, LibrarySong, Session, EmailCode, CachedLookup];

let connection: DataSource;

export async function connectToDB(
  sqliteFile = config.demo ? 'zupe-demo.sqlite' : config.sqliteFile,
) {
  // synchronize creates the tables on first run. The table names are new, so a
  // database left over from the 2022 version is not touched.
  connection =
    config.mysqlUrl && !config.demo
      ? new DataSource({
          type: 'mysql',
          url: config.mysqlUrl,
          charset: 'utf8mb4',
          timezone: 'Z',
          entities,
          synchronize: true,
        })
      : new DataSource({
          type: 'better-sqlite3',
          database: sqliteFile,
          entities,
          synchronize: true,
        });
  await connection.initialize();
  await deleteExpired();
}

export async function disconnectDB() {
  await connection.destroy();
}

async function deleteExpired() {
  const expired = { expiresAt: LessThan(new Date()) };
  await connection.getRepository(Session).delete(expired);
  await connection.getRepository(EmailCode).delete(expired);
  await connection.getRepository(CachedLookup).delete(expired);
}

// --- Accounts

export async function findUserByEmail(email: string) {
  return connection.getRepository(User).findOneBy({ email });
}

/** Returns null if the email already has an account. */
export async function saveUser(details: Omit<User, 'uid'>) {
  const users = connection.getRepository(User);
  const user = users.create({ ...details, uid: randomUUID() });
  try {
    await users.insert(user);
    return user;
  } catch (error) {
    // Two sign-ups at the same moment: the database lets only one in.
    if (await findUserByEmail(details.email)) return null;
    throw error;
  }
}

export async function saveSession(tokenHash: string, uid: string, expiresAt: Date) {
  await connection.getRepository(Session).insert({ tokenHash, uid, expiresAt });
}

export async function findSessionUser(tokenHash: string) {
  const session = await connection
    .getRepository(Session)
    .findOneBy({ tokenHash, expiresAt: MoreThan(new Date()) });
  return session && connection.getRepository(User).findOneBy({ uid: session.uid });
}

export async function deleteSession(tokenHash: string) {
  await connection.getRepository(Session).delete({ tokenHash });
}

// --- Email codes

export async function saveEmailCode(email: string, codeHash: string, expiresAt: Date) {
  await connection
    .getRepository(EmailCode)
    .save({ email, codeHash, expiresAt, attempts: 0, verifiedTokenHash: null });
}

/** Counts the attempt first, so guessing many codes at once can't get past the limit. */
export async function takeEmailCodeAttempt(email: string) {
  const codes = connection.getRepository(EmailCode);
  await codes.increment({ email }, 'attempts', 1);
  return codes.findOneBy({ email, expiresAt: MoreThan(new Date()) });
}

export async function markEmailVerified(email: string, verifiedTokenHash: string, expiresAt: Date) {
  await connection.getRepository(EmailCode).update({ email }, { verifiedTokenHash, expiresAt });
}

export async function isEmailVerified(email: string, verifiedTokenHash: string) {
  return connection
    .getRepository(EmailCode)
    .existsBy({ email, verifiedTokenHash, expiresAt: MoreThan(new Date()) });
}

export async function deleteEmailCode(email: string) {
  await connection.getRepository(EmailCode).delete({ email });
}

// --- Preferences

export async function savePreferences(preferences: Preferences) {
  await connection.getRepository(Preferences).save(preferences);
}

export async function getPreferences(uid: string) {
  return connection.getRepository(Preferences).findOneBy({ uid });
}

// --- Library

export async function isInLibrary(uid: string, trackId: string) {
  return connection.getRepository(LibrarySong).existsBy({ uid, trackId });
}

export async function saveToLibrary(uid: string, trackId: string) {
  await connection.getRepository(LibrarySong).save({ uid, trackId, savedAt: new Date() });
}

export async function getSongsFromLib(uid: string) {
  const songs = await connection
    .getRepository(LibrarySong)
    .find({ where: { uid }, order: { savedAt: 'DESC' } });
  return songs.map((song) => song.trackId);
}

export async function deleteFromLibrary(uid: string, trackId: string) {
  await connection.getRepository(LibrarySong).delete({ uid, trackId });
}

// --- Cached lookups

export async function getCached(key: string): Promise<unknown> {
  const row = await connection
    .getRepository(CachedLookup)
    .findOneBy({ key, expiresAt: MoreThan(new Date()) });
  return row ? JSON.parse(row.value) : undefined;
}

export async function setCached(key: string, value: unknown, days: number) {
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  await connection
    .getRepository(CachedLookup)
    .save({ key, value: JSON.stringify(value), expiresAt });
}

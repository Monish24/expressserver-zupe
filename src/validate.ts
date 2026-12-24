import { HttpError } from './errors';

type Body = Record<string, unknown> | undefined;

export function text(body: Body, key: string, label: string, max = 255): string {
  const value = body?.[key];
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${label} is missing.`);
  if (value.trim().length > max) throw new HttpError(400, `${label} is too long.`);
  return value.trim();
}

export function optionalText(body: Body, key: string, label: string, max = 255) {
  const value = body?.[key];
  return value === undefined || value === null || value === '' ? null : text(body, key, label, max);
}

export function email(body: Body): string {
  const value = text(body, 'email', 'Email').toLowerCase();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value)) {
    throw new HttpError(400, 'That email address does not look right.');
  }
  return value;
}

/** Not trimmed: spaces are allowed in passwords. */
export function password(body: Body): string {
  const value = body?.password;
  if (typeof value !== 'string' || !value) throw new HttpError(400, 'Password is missing.');
  if (value.length > 200) throw new HttpError(400, 'Password is too long.');
  return value;
}

export function birthday(body: Body): string | null {
  const value = optionalText(body, 'birthday', 'Birthday')?.slice(0, 10);
  if (!value) return null;
  const date = new Date(`${value}T00:00:00Z`);
  const real = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  if (!real || date.getTime() > Date.now() || date.getUTCFullYear() < 1900) {
    throw new HttpError(400, 'That birthday does not look right.');
  }
  return value;
}

export function three(body: Body, key: string): [string, string, string] {
  const value = body?.[key];
  const good =
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((item) => typeof item === 'string' && item && item.length <= 100);
  if (!good) throw new HttpError(400, `Please pick three ${key}.`);
  return value as [string, string, string];
}

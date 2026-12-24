import { sha256 } from '../security';
import { getCached, setCached } from '../database';

const running = new Map<string, Promise<unknown>>();

/** Returns the kept answer for `key`, or looks it up and keeps it for `days`. */
export async function cached<T>(name: string, days: number, lookUp: () => Promise<T>): Promise<T> {
  // Hashed because ids differ only by capital letters, which MySQL ignores when comparing text.
  const key = sha256(name);
  const kept = await getCached(key);
  if (kept !== undefined) return kept as T;

  // If two people ask the same thing at once, look it up once.
  let lookup = running.get(key) as Promise<T> | undefined;
  if (!lookup) {
    lookup = lookUp()
      .then(async (value) => {
        await setCached(key, value, days);
        return value;
      })
      .finally(() => running.delete(key));
    running.set(key, lookup);
  }
  return lookup;
}

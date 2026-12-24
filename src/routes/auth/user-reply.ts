import { getPreferences } from '../../database';
import type { User } from '../../database/models/user';

/** What the website is told about someone. Never includes the password hash. */
export async function userReply(user: User) {
  return {
    uid: user.uid,
    fullname: user.fullname,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    hasPreferences: (await getPreferences(user.uid)) !== null,
  };
}

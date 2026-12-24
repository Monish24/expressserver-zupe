import type { Express } from 'express';
import { getPreferences, savePreferences } from '../../database';
import { HttpError } from '../../errors';
import { currentUser } from '../../session';
import { three } from '../../validate';

export function prefs(app: Express) {
  app.put('/api/preferences', async (req, res) => {
    const { uid } = await currentUser(req);
    const picked = {
      genres: three(req.body, 'genres'),
      artists: three(req.body, 'artists'),
      albums: three(req.body, 'albums'),
    };
    await savePreferences({ uid, ...picked });
    res.json(picked);
  });

  app.get('/api/preferences', async (req, res) => {
    const saved = await getPreferences((await currentUser(req)).uid);
    if (!saved) throw new HttpError(404, 'No favourites have been picked yet.');
    const { genres, artists, albums } = saved;
    res.json({ genres, artists, albums });
  });
}

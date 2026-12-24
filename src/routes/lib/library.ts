import type { Express } from 'express';
import { deleteFromLibrary, getSongsFromLib, isInLibrary, saveToLibrary } from '../../database';
import type { Music } from '../../music/types';
import { currentUser } from '../../session';
import { text } from '../../validate';

export function ulib(app: Express, { catalogue }: Music) {
  app.get('/lib/songs', async (req, res) => {
    const ids = await getSongsFromLib((await currentUser(req)).uid);
    res.json(ids.length ? await catalogue.tracks(ids) : []);
  });

  app.post('/lib/songs', async (req, res) => {
    const { uid } = await currentUser(req);
    const trackId = text(req.body, 'trackId', 'Song', 100);
    if (await isInLibrary(uid, trackId)) {
      res.json({ saved: true });
      return;
    }
    const track = await catalogue.track(trackId); // makes sure it exists
    await saveToLibrary(uid, track.id);
    res.status(201).json({ saved: true });
  });

  app.delete('/lib/songs/:trackId', async (req, res) => {
    await deleteFromLibrary((await currentUser(req)).uid, req.params.trackId);
    res.sendStatus(204);
  });
}

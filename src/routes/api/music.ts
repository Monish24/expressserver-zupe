import type { Express } from 'express';
import { getPreferences } from '../../database';
import { HttpError } from '../../errors';
import { dashboardRows } from '../../music/dashboard';
import type { Music, SearchType } from '../../music/types';
import { currentUser } from '../../session';
import { text } from '../../validate';

const searchTypes: SearchType[] = ['track', 'artist', 'album', 'playlist'];

export function musicApi(app: Express, music: Music) {
  const { catalogue, player } = music;

  app.get('/api/search', async (req, res) => {
    await currentUser(req);
    const query = text(req.query, 'q', 'Search text', 200);
    const type = searchTypes.find((known) => known === req.query.type);
    if (!type) throw new HttpError(400, `type must be one of ${searchTypes.join(', ')}.`);
    res.json(await catalogue.search(type, query));
  });

  app.get('/api/albums/:id', async (req, res) => {
    await currentUser(req);
    res.json(await catalogue.album(req.params.id));
  });

  app.get('/api/artists/:id', async (req, res) => {
    await currentUser(req);
    res.json(await catalogue.artist(req.params.id));
  });

  app.get('/api/artists/:id/albums', async (req, res) => {
    await currentUser(req);
    res.json(await catalogue.artistAlbums(req.params.id));
  });

  app.get('/api/artists/:id/top-tracks', async (req, res) => {
    await currentUser(req);
    res.json(await catalogue.artistTopTracks(req.params.id));
  });

  app.get('/api/artists/:id/related', async (req, res) => {
    await currentUser(req);
    res.json(await catalogue.relatedArtists(req.params.id));
  });

  app.get('/api/playlists/:id', async (req, res) => {
    await currentUser(req);
    res.json(await catalogue.playlist(req.params.id));
  });

  app.get('/api/tracks/:id', async (req, res) => {
    await currentUser(req);
    res.json(await catalogue.track(req.params.id));
  });

  app.get('/api/dashboard', async (req, res) => {
    const { uid } = await currentUser(req);
    res.json({ rows: await dashboardRows(catalogue, await getPreferences(uid)) });
  });

  app.post('/api/play', async (req, res) => {
    await currentUser(req);
    const track = await catalogue.track(text(req.body, 'trackId', 'Song', 100));
    res.json({ videoId: await player.findVideo(track), track });
  });
}

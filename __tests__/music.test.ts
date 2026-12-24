import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectToDB, disconnectDB } from '../src/database';
import { HttpError } from '../src/errors';
import { demoMusic } from '../src/music/demo';
import { signedUp, testApp } from './helpers';

beforeAll(() => connectToDB(':memory:'));
afterAll(disconnectDB);

const favourites = {
  genres: ['indie', 'rock', 'jazz'],
  artists: ['demo-artist-1', 'demo-artist-2', 'demo-artist-3'],
  albums: ['demo-album-1', 'demo-album-2', 'demo-album-3'],
};

it.each([
  ['get', '/api/preferences'],
  ['put', '/api/preferences'],
  ['get', '/api/search?q=a&type=track'],
  ['get', '/api/albums/x'],
  ['get', '/api/artists/x'],
  ['get', '/api/artists/x/albums'],
  ['get', '/api/artists/x/top-tracks'],
  ['get', '/api/artists/x/related'],
  ['get', '/api/playlists/x'],
  ['get', '/api/tracks/x'],
  ['get', '/api/dashboard'],
  ['post', '/api/play'],
  ['get', '/lib/songs'],
  ['post', '/lib/songs'],
  ['delete', '/lib/songs/x'],
] as const)('%s %s needs a login', async (method, path) => {
  await request(testApp())[method](path).expect(401);
});

it('saves the three favourites of each kind', async () => {
  const browser = await signedUp(testApp());
  await browser.get('/api/preferences').expect(404);
  await browser
    .put('/api/preferences')
    .send({ ...favourites, artists: ['a', 'b'] })
    .expect(400);
  await browser.put('/api/preferences').send(favourites).expect(200, favourites);
  await browser.put('/api/preferences').send(favourites).expect(200);
  await browser.get('/api/preferences').expect(200, favourites);
  expect((await browser.get('/auth/me')).body.hasPreferences).toBe(true);
});

it('fills the home page', async () => {
  const browser = await signedUp(testApp());
  const keys = async () =>
    (await browser.get('/api/dashboard').expect(200)).body.rows.map(
      (row: { key: string }) => row.key,
    );

  expect(await keys()).toEqual(['newReleases', 'mood', 'charts']);
  await browser.put('/api/preferences').send(favourites).expect(200);
  expect(await keys()).toEqual([
    'newReleases',
    'bestOf',
    'moreLike',
    'genre1',
    'genre2',
    'discoverAlbums',
    'genre3',
    'artistsForYou',
    'mood',
    'charts',
  ]);
});

it('leaves out home page rows that fail, and only errors when all of them do', async () => {
  const broken = async () => {
    throw new HttpError(502, 'Spotify is not answering right now.');
  };
  const withCatalogue = (changes: object) =>
    testApp({ music: { ...demoMusic, catalogue: { ...demoMusic.catalogue, ...changes } } });

  const one = await signedUp(withCatalogue({ newReleases: broken }));
  const { rows } = (await one.get('/api/dashboard').expect(200)).body;
  expect(rows).toHaveLength(2);

  const all = await signedUp(withCatalogue({ newReleases: broken, search: broken }));
  await all.get('/api/dashboard').expect(502, { error: 'Spotify is not answering right now.' });
});

it('searches, opens and plays', async () => {
  const browser = await signedUp(testApp());
  for (const type of ['track', 'artist', 'album', 'playlist']) {
    const found = (await browser.get(`/api/search?q=neon&type=${type}`).expect(200)).body;
    expect(found.length).toBeGreaterThan(0);
    await browser.get(`/api/${type}s/${found[0].id}`).expect(200);
  }
  await browser.get('/api/search?q=neon&type=video').expect(400);
  await browser.get('/api/albums/missing').expect(404);

  const played = await browser.post('/api/play').send({ trackId: 'demo-track-1-1' }).expect(200);
  expect(played.body).toMatchObject({
    videoId: expect.any(String),
    track: { id: 'demo-track-1-1' },
  });
});

it('keeps a separate library for each person', async () => {
  const app = testApp();
  const [a, b] = [await signedUp(app), await signedUp(app)];
  const save = { trackId: 'demo-track-2-3' };

  await a.post('/lib/songs').send(save).expect(201);
  await a.post('/lib/songs').send(save).expect(200);
  await b.post('/lib/songs').send(save).expect(201);
  await a.post('/lib/songs').send({ trackId: 'missing' }).expect(404);

  await a.delete('/lib/songs/demo-track-2-3').expect(204);
  await a.get('/lib/songs').expect(200, []);
  const left = (await b.get('/lib/songs').expect(200)).body;
  expect(left).toHaveLength(1);
  expect(left[0]).toMatchObject({ id: 'demo-track-2-3', album: { id: 'demo-album-2' } });
});

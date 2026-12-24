import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { connectToDB, disconnectDB } from '../src/database';
import { SpotifyCatalogue } from '../src/music/spotify';
import type { Track } from '../src/music/types';
import { YouTubePlayer } from '../src/music/youtube';

beforeAll(() => connectToDB(':memory:'));
afterAll(disconnectDB);
afterEach(() => vi.restoreAllMocks());

/** A made-up id that looks like Spotify's. Different every time, so nothing is cached. */
const newId = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`.padEnd(22, 'x').slice(0, 22);

type Reply = { status?: number; body: unknown };

/** Stands in for the internet. Records each address that was asked for. */
function internet(answer: (url: URL) => Reply) {
  const asked: URL[] = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input));
    asked.push(url);
    const { status = 200, body } = answer(url);
    return Response.json(body, { status });
  });
  return asked;
}

/** Spotify, already accepting the login. */
const spotify = (answer: (url: URL) => Reply) =>
  internet((url) =>
    url.hostname === 'accounts.spotify.com'
      ? { body: { access_token: 'token', expires_in: 3600 } }
      : answer(url),
  );

const catalogue = () => new SpotifyCatalogue('id', 'secret', 'IN');

const album = {
  id: 'album',
  name: 'Album',
  album_type: 'album',
  release_date: '2020-01-01',
  total_tracks: 1,
  images: [{ url: 'cover', width: 640 }],
  artists: [{ id: 'artist', name: 'Artist', href: 'x' }],
};
const song = (id: string | null, artists = album.artists) => ({
  id,
  type: 'track',
  name: 'Song',
  duration_ms: 1000,
  artists,
  album,
});
const zupeTrack = (id: string): Track => ({
  id,
  name: 'Song',
  duration_ms: 1000,
  artists: [{ id: 'artist', name: 'Artist' }],
  album: { id: 'album', name: 'Album', images: [{ url: 'cover' }] },
});

it('searches Spotify within its limit, and asks only once for the same search', async () => {
  const asked = spotify(() => ({ body: { tracks: { items: [song('a'), null] } } }));
  const query = `search ${newId()}`;
  const spotifyCatalogue = catalogue();
  expect(await spotifyCatalogue.search('track', query)).toEqual([zupeTrack('a')]);
  expect(await spotifyCatalogue.search('track', query)).toEqual([zupeTrack('a')]);

  const searches = asked.filter((url) => url.pathname === '/v1/search');
  expect(searches).toHaveLength(1);
  expect(Object.fromEntries(searches[0].searchParams)).toEqual({
    q: query,
    type: 'track',
    limit: '10',
    market: 'IN',
  });
});

it("hides Spotify's own playlists, which apps can no longer open", async () => {
  const playlist = (id: string, owner: string) => ({
    id,
    name: id,
    description: '<a href="x">Rock</a> &amp; roll',
    images: null,
    owner: { id: owner, display_name: owner },
  });
  spotify(() => ({
    body: { playlists: { items: [null, playlist('one', 'spotify'), playlist('two', 'sam')] } },
  }));
  expect(await catalogue().search('playlist', newId())).toEqual([
    {
      id: 'two',
      name: 'two',
      description: 'Rock & roll',
      images: [],
      type: 'playlist',
      owner: { display_name: 'sam' },
    },
  ]);
});

it('reads playlist songs from the new address and skips what is not a song', async () => {
  const id = newId();
  spotify((url) =>
    url.pathname.endsWith('/items')
      ? {
          body: {
            total: 4,
            items: [
              { item: song('a') },
              { item: null },
              { item: song(null) },
              { item: { ...song('b'), type: 'episode' } },
            ],
          },
        }
      : { body: { id, name: 'Mix', description: null, images: [], owner: { id: 'sam' } } },
  );
  expect((await catalogue().playlist(id)).tracks).toEqual({
    total: 4,
    items: [{ track: zupeTrack('a') }],
  });
});

it("finds an artist's top songs", async () => {
  const id = newId();
  const self = { id, name: 'Self', href: 'x' };
  const other = { id: 'other', name: 'Other', href: 'x' };
  spotify((url) => {
    if (url.pathname !== '/v1/search') return { body: self };
    const items =
      url.searchParams.get('offset') === '0'
        ? [song('a', [self, other]), song('b', [other]), null]
        : [song('a', [self]), song('c', [self])];
    return { body: { tracks: { items } } };
  });
  const top = await catalogue().artistTopTracks(id);
  expect(top.map((track) => track.id)).toEqual(['a', 'c']);
});

it('relates artists who turn up in the same playlists, most often first', async () => {
  const id = newId();
  const by = (artistId: string) => ({ item: song('s', [{ id: artistId, name: 'N', href: 'x' }]) });
  const playlists: Record<string, ReturnType<typeof by>[] | null> = {
    [newId()]: [by('once'), by('once'), by('once'), by(id), by('twice')],
    [newId()]: [by('twice')],
    [newId()]: null, // can't be opened
  };
  const details = (playlistId: string) => ({
    id: playlistId,
    name: 'Mix',
    description: null,
    images: [],
    owner: { id: 'sam', display_name: 'Sam' },
  });
  spotify((url) => {
    const [, , kind, itemId, part] = url.pathname.split('/');
    if (kind === 'search') {
      return { body: { playlists: { items: Object.keys(playlists).map(details) } } };
    }
    if (part === 'items') {
      const items = playlists[itemId];
      return items ? { body: { total: items.length, items } } : { status: 403, body: {} };
    }
    if (kind === 'playlists') return { body: details(itemId) };
    if (itemId) return { body: { id, name: `Self ${id}` } };
    const ids = url.searchParams.get('ids')!.split(',');
    return { body: { artists: ids.map((one) => ({ id: one, name: one })) } };
  });
  const related = await catalogue().relatedArtists(id);
  expect(related.map((artist) => artist.id)).toEqual(['twice', 'once']);
});

it("puts an artist's best known albums first", async () => {
  const id = newId();
  const make = (name: string, artistId = id) => ({
    ...album,
    id: name,
    name,
    artists: [{ id: artistId, name: 'N', href: 'x' }],
  });
  spotify((url) => {
    if (url.pathname === '/v1/search') {
      return { body: { albums: { items: [make('Famous'), make('Not theirs', 'other')] } } };
    }
    if (url.pathname.endsWith('/albums')) {
      return { body: { items: [make('New'), make('Famous')], next: null } };
    }
    return { body: { id, name: `Self ${id}` } };
  });
  const albums = await catalogue().artistAlbums(id);
  expect(albums.map((one) => one.name)).toEqual(['Famous', 'New']);
});

it('loads a big library fifty songs at a time and leaves out deleted songs', async () => {
  const asked = spotify((url) => ({
    body: {
      tracks: url.searchParams
        .get('ids')!
        .split(',')
        .map((id) => (id === 'gone' ? null : song(id))),
    },
  }));
  const ids = [...Array.from({ length: 60 }, (_, i) => `song${i}`), 'gone'];
  const tracks = await catalogue().tracks(ids);
  expect(tracks.map((track) => track.id)).toEqual(ids.slice(0, 60));
  expect(asked.filter((url) => url.pathname === '/v1/tracks')).toHaveLength(2);
});

it('logs in to Spotify again when the login has run out', async () => {
  let logins = 0;
  internet((url) => {
    if (url.hostname === 'accounts.spotify.com') {
      logins++;
      return { body: { access_token: 'token', expires_in: 3600 } };
    }
    return logins === 1 ? { status: 401, body: {} } : { body: song('a') };
  });
  expect((await catalogue().track(newId())).id).toBe('a');
  expect(logins).toBe(2);
});

it.each([
  [404, 404],
  [403, 502],
  [429, 502],
  [500, 502],
])('turns a Spotify %i into a readable %i', async (status, expected) => {
  spotify(() => ({ status, body: { error: {} } }));
  await expect(catalogue().track(newId())).rejects.toMatchObject({
    status: expected,
    message: expect.stringContaining('Spotify'),
  });
});

it('says when the Spotify keys are missing or wrong', async () => {
  internet(() => ({ status: 400, body: { error: 'invalid_client' } }));
  await expect(catalogue().track(newId())).rejects.toMatchObject({ status: 503 });
  const noKeys = new SpotifyCatalogue('', '', 'IN');
  await expect(noKeys.track(newId())).rejects.toMatchObject({ status: 503 });
});

it('never sends an odd id to Spotify', async () => {
  const asked = spotify(() => ({ body: {} }));
  await expect(catalogue().album('../me')).rejects.toMatchObject({ status: 404 });
  expect(asked).toHaveLength(0);
});

it('looks each song up on YouTube only once', async () => {
  const asked = internet(() => ({ body: { items: [{ id: { videoId: 'abc' } }] } }));
  const track = zupeTrack(newId());
  const player = new YouTubePlayer('key');
  // Two people press play at the same moment, then someone plays it again later.
  expect(await Promise.all([player.findVideo(track), player.findVideo(track)])).toEqual([
    'abc',
    'abc',
  ]);
  expect(await player.findVideo(track)).toBe('abc');
  const searches = asked.filter((url) => url.pathname.endsWith('/search'));
  expect(searches).toHaveLength(1);
  expect(searches[0].searchParams.get('q')).toBe('Song Artist');
});

it('picks the video that is as long as the song', async () => {
  const lengths = { teaser: 'PT53S', loop: 'PT1H0M5S', right: 'PT4M20S' };
  const find = async (duration_ms: number, detailsStatus = 200) => {
    internet((url) =>
      url.pathname.endsWith('/search')
        ? { body: { items: Object.keys(lengths).map((videoId) => ({ id: { videoId } })) } }
        : {
            status: detailsStatus,
            body: {
              items: Object.entries(lengths).map(([id, duration]) => ({
                id,
                contentDetails: { duration },
              })),
            },
          },
    );
    return new YouTubePlayer('key').findVideo({ ...zupeTrack(newId()), duration_ms });
  };
  expect(await find(262_000)).toBe('right');
  expect(await find(3_600_000)).toBe('loop');
  // Nothing fits, or the lengths can't be read: YouTube's first result.
  expect(await find(120_000)).toBe('teaser');
  expect(await find(262_000, 500)).toBe('teaser');
});

it('explains YouTube problems, and does not remember them', async () => {
  const track = zupeTrack(newId());
  await expect(new YouTubePlayer('').findVideo(track)).rejects.toMatchObject({ status: 503 });

  const player = new YouTubePlayer('key');
  internet(() => ({ status: 403, body: { error: { errors: [{ reason: 'quotaExceeded' }] } } }));
  await expect(player.findVideo(track)).rejects.toMatchObject({ status: 429 });
  internet(() => ({ body: { items: [] } }));
  await expect(player.findVideo(track)).rejects.toMatchObject({ status: 404 });
  internet(() => ({ body: { items: [{ id: { videoId: 'abc' } }] } }));
  expect(await player.findVideo(track)).toBe('abc');
});

import { HttpError } from '../errors';
import { cached } from './cache';
import { fetchJson, ServiceError } from './fetch-json';
import type {
  Album,
  AlbumDetail,
  Artist,
  ArtistRef,
  Catalogue,
  Image,
  Playlist,
  PlaylistDetail,
  SearchType,
  Track,
} from './types';

// --- The parts of Spotify's replies that we use

interface SpotifyArtist extends ArtistRef {
  images?: Image[];
  genres?: string[];
}

interface SpotifyAlbum {
  id: string;
  name: string;
  album_type: string;
  release_date: string;
  total_tracks: number;
  images: Image[];
  artists: ArtistRef[];
}

interface SpotifySong {
  id: string | null; // null for files someone added from their own computer
  type?: string;
  name: string;
  duration_ms: number;
  artists: ArtistRef[];
}

type SpotifyTrack = SpotifySong & { album: SpotifyAlbum };

interface SpotifyPlaylist {
  id: string;
  name: string;
  description: string | null;
  images: Image[] | null;
  owner: { id: string; display_name: string | null };
}

interface Page<T> {
  items: T[];
  next: string | null;
  total: number;
}

type SearchReply = Partial<
  Record<
    `${SearchType}s`,
    Page<(SpotifyTrack & SpotifyArtist & SpotifyAlbum & SpotifyPlaylist) | null>
  >
>;

// --- Turning them into Zupe's shapes

const images = (list: Image[] | null | undefined): Image[] =>
  (list ?? []).map(({ url }) => ({ url }));
const refs = (list: ArtistRef[]): ArtistRef[] => list.map(({ id, name }) => ({ id, name }));

const toArtist = (artist: SpotifyArtist): Artist => ({
  id: artist.id,
  name: artist.name,
  images: images(artist.images),
  genres: artist.genres ?? [],
});

const toAlbum = (album: SpotifyAlbum): Album => ({
  id: album.id,
  name: album.name,
  album_type: album.album_type,
  release_date: album.release_date,
  total_tracks: album.total_tracks,
  images: images(album.images),
  artists: refs(album.artists),
});

const toTrack = (track: SpotifySong, album: SpotifyAlbum): Track => ({
  id: track.id ?? '',
  name: track.name,
  duration_ms: track.duration_ms,
  artists: refs(track.artists),
  album: { id: album.id, name: album.name, images: images(album.images) },
});

/** Spotify sends playlist descriptions as HTML. Zupe shows plain text. */
const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

const toPlaylist = (playlist: SpotifyPlaylist): Playlist => ({
  id: playlist.id,
  name: playlist.name,
  description: plainText(playlist.description ?? ''),
  images: images(playlist.images),
  type: 'playlist',
  owner: { display_name: playlist.owner.display_name ?? '' },
});

/** Keeps the first of each, judged by `key`. */
export function unique<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(key(item)) && seen.add(key(item)));
}

/** Spotify's search has its own "field:value" language, where quotes have a meaning. */
const quoted = (value: string) => `"${value.replace(/"/g, '')}"`;

/** Spotify allows at most this many results per search. */
const SEARCH_LIMIT = 10;
const TRACKS_PER_REQUEST = 50;
/** Spotify doesn't want lasting copies of its data, so answers are only kept for a day. */
const DAYS = 1;

/**
 * Song information from Spotify. The server logs in with the app's own id and secret,
 * so nobody using Zupe needs a Spotify account.
 */
export class SpotifyCatalogue implements Catalogue {
  private token = '';
  private tokenExpires = 0;
  private tokenRequest: Promise<void> | undefined;

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    /** Two-letter country. Spotify only returns what can be played there. */
    private readonly market: string,
  ) {}

  async search(type: SearchType, query: string) {
    const key = `spotify:search:${type}:${query.toLowerCase()}`;
    return cached<Track[] | Artist[] | Album[] | Playlist[]>(key, DAYS, async () => {
      const reply = (await this.get('search', {
        q: query,
        type,
        limit: String(SEARCH_LIMIT),
      })) as SearchReply;
      // Spotify leaves gaps (nulls) in search results, mostly for playlists.
      const found = (reply[`${type}s`]?.items ?? []).filter((item) => item !== null);

      if (type === 'track') return found.map((track) => toTrack(track, track.album));
      if (type === 'artist') return found.map(toArtist);
      if (type === 'album') return found.map(toAlbum);
      // Spotify no longer lets apps open the playlists it makes itself.
      return found.filter((playlist) => playlist.owner.id !== 'spotify').map(toPlaylist);
    });
  }

  async album(id: string): Promise<AlbumDetail> {
    return cached(`spotify:album:${spotifyId(id)}`, DAYS, async () => {
      const album = (await this.get(`albums/${id}`)) as SpotifyAlbum & {
        tracks: Page<SpotifySong>;
      };
      return {
        ...toAlbum(album),
        tracks: { items: album.tracks.items.map((track) => toTrack(track, album)) },
      };
    });
  }

  async artist(id: string): Promise<Artist> {
    return cached(`spotify:artist:${spotifyId(id)}`, DAYS, async () =>
      toArtist((await this.get(`artists/${id}`)) as SpotifyArtist),
    );
  }

  async artistAlbums(id: string): Promise<Album[]> {
    return cached(`spotify:artist-albums:${spotifyId(id)}`, DAYS, async () => {
      const albums: SpotifyAlbum[] = [];
      for (let page = 0; page < 3; page++) {
        const reply = (await this.get(`artists/${id}/albums`, {
          include_groups: 'album,single',
          limit: '10',
          offset: String(page * 10),
        })) as Page<SpotifyAlbum>;
        albums.push(...reply.items);
        if (!reply.next) break;
      }
      return unique(albums.map(toAlbum), (album) => album.name);
    });
  }

  /** Spotify removed its top songs list in February 2026. Search puts popular songs first. */
  async artistTopTracks(id: string): Promise<Track[]> {
    const { name } = await this.artist(id);
    const found = (await this.search('track', `artist:${quoted(name)}`)) as Track[];
    return found.filter((track) => track.artists.some((artist) => artist.id === id));
  }

  /** Spotify removed related artists in 2024. These are the artists who share songs with them. */
  async relatedArtists(id: string): Promise<Artist[]> {
    const tracks = await this.artistTopTracks(id);
    const others = tracks.flatMap((track) => track.artists).filter((artist) => artist.id !== id);
    const ids = unique(others, (artist) => artist.id).map((artist) => artist.id);
    if (ids.length === 0) return [];
    return cached(`spotify:related:${id}`, DAYS, async () => {
      const reply = (await this.get('artists', { ids: ids.slice(0, 20).join(',') })) as {
        artists: (SpotifyArtist | null)[];
      };
      return reply.artists.filter((artist) => artist !== null).map(toArtist);
    });
  }

  async playlist(id: string): Promise<PlaylistDetail> {
    return cached(`spotify:playlist:${spotifyId(id)}`, DAYS, async () => {
      const playlist = (await this.get(`playlists/${id}`)) as SpotifyPlaylist;
      const page = (await this.get(`playlists/${id}/items`, { limit: '100' })) as Page<{
        item: SpotifyTrack | null;
      }>;
      const items = page.items.flatMap(({ item }) =>
        item?.id && item.type === 'track' ? [{ track: toTrack(item, item.album) }] : [],
      );
      return { ...toPlaylist(playlist), tracks: { total: page.total, items } };
    });
  }

  async track(id: string): Promise<Track> {
    return cached(`spotify:track:${spotifyId(id)}`, DAYS, async () => {
      const track = (await this.get(`tracks/${id}`)) as SpotifyTrack;
      return toTrack(track, track.album);
    });
  }

  async tracks(ids: string[]): Promise<Track[]> {
    const found: Track[] = [];
    for (let start = 0; start < ids.length; start += TRACKS_PER_REQUEST) {
      const some = ids.slice(start, start + TRACKS_PER_REQUEST);
      const reply = (await this.get('tracks', { ids: some.join(',') })) as {
        tracks: (SpotifyTrack | null)[];
      };
      // null means Spotify no longer has the song.
      found.push(
        ...reply.tracks
          .filter((track) => track !== null)
          .map((track) => toTrack(track, track.album)),
      );
    }
    return found;
  }

  /** Spotify removed its new releases list, but search can still find albums from the last two weeks. */
  async newReleases(): Promise<Album[]> {
    return (await this.search('album', 'tag:new')) as Album[];
  }

  async artistsInGenre(genre: string): Promise<Artist[]> {
    return (await this.search('artist', `genre:${quoted(genre)}`)) as Artist[];
  }

  async albumsInGenre(genre: string): Promise<Album[]> {
    return cached(`spotify:genre-albums:${genre}`, DAYS, async () => {
      // Only songs can be searched by genre, so take the albums those songs are on.
      const reply = (await this.get('search', {
        q: `genre:${quoted(genre)}`,
        type: 'track',
        limit: String(SEARCH_LIMIT),
      })) as { tracks: Page<SpotifyTrack | null> };
      const albums = reply.tracks.items.flatMap((track) => (track ? [toAlbum(track.album)] : []));
      return unique(albums, (album) => album.id);
    });
  }

  // --- Talking to Spotify

  private async get(
    path: string,
    params: Record<string, string> = {},
    retry = true,
  ): Promise<unknown> {
    if (!this.clientId || !this.clientSecret) {
      throw new HttpError(503, 'Songs are not set up yet: the server needs its Spotify keys.');
    }
    if (Date.now() >= this.tokenExpires) {
      this.tokenRequest ??= this.logIn().finally(() => (this.tokenRequest = undefined));
      await this.tokenRequest;
    }

    const url = new URL(`https://api.spotify.com/v1/${path}`);
    url.search = new URLSearchParams({ ...params, market: this.market }).toString();
    try {
      return await fetchJson('Spotify', url, {
        headers: { Authorization: `Bearer ${this.token}` },
      });
    } catch (error) {
      if (!(error instanceof ServiceError)) throw error;
      if (error.serviceStatus === 401 && retry) {
        this.tokenExpires = 0;
        return this.get(path, params, false);
      }
      if (error.serviceStatus === 400 || error.serviceStatus === 404) {
        throw new HttpError(404, 'Spotify could not find that.');
      }
      if (error.serviceStatus === 403) {
        throw new HttpError(502, 'Spotify does not let Zupe see that.');
      }
      if (error.serviceStatus === 429) {
        throw new HttpError(502, 'Spotify asked Zupe to slow down. Please try again in a while.');
      }
      throw error;
    }
  }

  private async logIn() {
    const keys = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    try {
      const reply = (await fetchJson('Spotify', new URL('https://accounts.spotify.com/api/token'), {
        method: 'POST',
        headers: { Authorization: `Basic ${keys}` },
        body: new URLSearchParams({ grant_type: 'client_credentials' }),
      })) as { access_token: string; expires_in: number };
      this.token = reply.access_token;
      this.tokenExpires = Date.now() + (reply.expires_in - 60) * 1000;
    } catch (error) {
      if (error instanceof ServiceError && [400, 401].includes(error.serviceStatus)) {
        throw new HttpError(503, 'Spotify did not accept the keys on the server.');
      }
      throw error;
    }
  }
}

/** Ids go into the address of the next request, so only let real ones through. */
function spotifyId(id: string) {
  if (!/^[A-Za-z0-9]{22}$/.test(id)) throw new HttpError(404, 'Spotify could not find that.');
  return id;
}

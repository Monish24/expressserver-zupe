import type { Preferences } from '../database/models/preferences';
import type { Album, Artist, Catalogue, Playlist } from './types';

type Row = { key: string; title: string } & (
  | { type: 'album'; items: Album[] }
  | { type: 'artist'; items: Artist[] }
  | { type: 'playlist'; items: Playlist[] }
);

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The home page rows, in the order of the 2022 page. */
export async function dashboardRows(
  catalogue: Catalogue,
  preferences: Preferences | null,
): Promise<Row[]> {
  const playlists = async (key: string, title: string, query: string): Promise<Row> => ({
    key,
    title,
    type: 'playlist',
    items: (await catalogue.search('playlist', query)) as Playlist[],
  });

  /** One album from each of up to five related artists. */
  const similarAlbums = async (artistId: string) => {
    const similar = (await catalogue.relatedArtists(artistId)).slice(0, 5);
    const albums = await Promise.all(
      similar.map(async (artist) => (await catalogue.artistAlbums(artist.id)).slice(0, 1)),
    );
    return albums.flat();
  };

  const rows: Promise<Row>[] = [];
  const add = (row: () => Promise<Row>) => rows.push(row());

  add(async () => ({
    key: 'newReleases',
    title: 'New Releases',
    type: 'album',
    items: await catalogue.newReleases(),
  }));
  if (preferences) {
    const [artist1, artist2] = preferences.artists;
    const [genre1, genre2, genre3] = preferences.genres;
    add(async () => ({
      key: 'bestOf',
      title: `Best Of ${(await catalogue.artist(artist1)).name}`,
      type: 'album',
      items: await catalogue.artistAlbums(artist1),
    }));
    add(async () => ({
      key: 'moreLike',
      title: `More Like ${(await catalogue.artist(artist2)).name}`,
      type: 'album',
      items: await similarAlbums(artist2),
    }));
    add(() => playlists('genre1', `${capital(genre1)} Playlists`, genre1));
    add(() => playlists('genre2', `${capital(genre2)} Playlists`, genre2));
    add(async () => ({
      key: 'discoverAlbums',
      title: 'Discover Albums',
      type: 'album',
      items: await catalogue.albumsInGenre(genre2),
    }));
    add(() => playlists('genre3', `${capital(genre3)} Playlists`, genre3));
    add(async () => ({
      key: 'artistsForYou',
      title: 'Artists For You',
      type: 'artist',
      items: (await catalogue.artistsInGenre(genre1)).filter(
        ({ id }) => !preferences.artists.includes(id),
      ),
    }));
  }
  add(() => playlists('mood', 'Mood', 'mood'));
  add(() => playlists('charts', 'Charts', 'top'));

  // One row failing should not take the whole home page down.
  const results = await Promise.allSettled(rows);
  const worked = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  const failed = results.find((result) => result.status === 'rejected');
  if (worked.length === 0 && failed) throw failed.reason;
  return worked.filter((row) => row.items.length > 0);
}

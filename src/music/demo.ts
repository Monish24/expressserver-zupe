import { HttpError } from '../errors';
import type { Album, AlbumDetail, Artist, Catalogue, Image, Music, Playlist, Track } from './types';

// Everything here is made up, so Zupe can be tried without any keys or network.

const colours = ['#d98c5f', '#6f8f72', '#7a6ca8', '#c25d6b', '#4f8a9b', '#c9a44c'];

/** A plain coloured square with the first letter on it. */
function cover(name: string, index: number): Image[] {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${colours[index % colours.length]}"/><text x="150" y="190" font-family="sans-serif" font-size="120" text-anchor="middle" fill="#fff">${name[0]}</text></svg>`;
  return [{ url: `data:image/svg+xml,${encodeURIComponent(svg)}` }];
}

const artists: Artist[] = [
  ['Paper Lanterns', 'indie'],
  ['Neon Monsoon', 'electronic'],
  ['The Quiet Hours', 'acoustic'],
  ['Copper Kites', 'rock'],
  ['Saffron Static', 'pop'],
  ['Late Train Home', 'jazz'],
].map(([name, genre], index) => ({
  id: `demo-artist-${index + 1}`,
  name,
  images: cover(name, index),
  genres: [genre],
}));

const albumNames = ['First Light', 'Long Way Round', 'Small Hours'];
const songNames = [
  'Morning Bells',
  'Glass Rivers',
  'Turn the Lamp Low',
  'Seven Streets',
  'Afterglow',
];

const albums: AlbumDetail[] = artists.flatMap((artist, a) =>
  albumNames.map((albumName, b) => {
    const number = a * albumNames.length + b + 1;
    const album: Album = {
      id: `demo-album-${number}`,
      name: `${albumName} (${artist.name})`,
      album_type: 'album',
      release_date: `${2019 + b}-0${a + 1}-15`,
      total_tracks: songNames.length,
      images: cover(albumName, a + b),
      artists: [{ id: artist.id, name: artist.name }],
    };
    const items = songNames.map((songName, c): Track => ({
      id: `demo-track-${number}-${c + 1}`,
      name: songName,
      duration_ms: (150 + ((number * 17 + c * 31) % 120)) * 1000,
      artists: album.artists,
      album: { id: album.id, name: album.name, images: album.images },
    }));
    return { ...album, tracks: { items } };
  }),
);

const tracks = albums.flatMap((album) => album.tracks.items);

const playlists: Playlist[] = [
  'Rainy Day Mood',
  'Top of the Week',
  'Study Session',
  'Road Trip',
].map((name, index) => ({
  id: `demo-playlist-${index + 1}`,
  name,
  description: 'A made-up playlist for trying out Zupe.',
  images: cover(name, index + 2),
  type: 'playlist',
  owner: { display_name: 'Zupe' },
}));

function find<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((one) => one.id === id);
  if (!item) throw new HttpError(404, 'That does not exist.');
  return item;
}

const summary = (detail: AlbumDetail): Album => {
  const { tracks: _, ...album } = detail;
  return album;
};
const albumsBy = (artistId: string) =>
  albums.filter((album) => album.artists[0].id === find(artists, artistId).id);

const catalogue: Catalogue = {
  async search(type, query) {
    const wanted = query.toLowerCase();
    const matches = (item: { name: string; artists?: { name: string }[] }) =>
      [item, ...(item.artists ?? [])].some(({ name }) => name.toLowerCase().includes(wanted));
    const some = <T extends { name: string }>(items: T[]) => {
      const found = items.filter(matches);
      // Searching for anything finds something, so every page can be tried.
      return (found.length ? found : items).slice(0, 15);
    };
    if (type === 'track') return some(tracks);
    if (type === 'artist') return some(artists);
    if (type === 'album') return some(albums).map(summary);
    return some(playlists);
  },
  album: async (id) => find(albums, id),
  artist: async (id) => find(artists, id),
  artistAlbums: async (id) => albumsBy(id).map(summary),
  artistTopTracks: async (id) => albumsBy(id).map((album) => album.tracks.items[0]),
  relatedArtists: async (id) => artists.filter((artist) => artist !== find(artists, id)),
  async playlist(id) {
    const playlist = find(playlists, id);
    const offset = playlists.indexOf(playlist);
    const items = tracks.filter((_, index) => index % 7 === offset).map((track) => ({ track }));
    return { ...playlist, tracks: { total: items.length, items } };
  },
  track: async (id) => find(tracks, id),
  tracks: async (ids) => ids.map((id) => find(tracks, id)),
  newReleases: async () => albums.slice(-8).map(summary),
  artistsInGenre: async () => artists.slice(1),
  albumsInGenre: async () => albums.filter((_, index) => index % 2 === 0).map(summary),
};

export const demoMusic: Music = {
  catalogue,
  // The sample video from YouTube's own player documentation.
  player: { findVideo: async () => 'M7lc1UVf-VE' },
};

// The shapes the website shows. They match what Spotify returned in 2022.

export interface Image {
  url: string;
}

export interface ArtistRef {
  id: string;
  name: string;
}

export interface Artist extends ArtistRef {
  images: Image[];
  genres: string[];
}

export interface Album {
  id: string;
  name: string;
  album_type: string;
  release_date: string;
  total_tracks: number;
  images: Image[];
  artists: ArtistRef[];
}

export interface Track {
  id: string;
  name: string;
  duration_ms: number;
  artists: ArtistRef[];
  album: { id: string; name: string; images: Image[] };
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  images: Image[];
  type: 'playlist';
  owner: { display_name: string };
}

export type AlbumDetail = Album & { tracks: { items: Track[] } };
export type PlaylistDetail = Playlist & { tracks: { total: number; items: { track: Track }[] } };

export type SearchType = 'track' | 'artist' | 'album' | 'playlist';

/**
 * Where song information comes from. To change it, write one more of these and
 * return it from createMusic() in ./index.ts.
 */
export interface Catalogue {
  search(type: SearchType, query: string): Promise<Track[] | Artist[] | Album[] | Playlist[]>;
  album(id: string): Promise<AlbumDetail>;
  artist(id: string): Promise<Artist>;
  artistAlbums(id: string): Promise<Album[]>;
  artistTopTracks(id: string): Promise<Track[]>;
  relatedArtists(id: string): Promise<Artist[]>;
  playlist(id: string): Promise<PlaylistDetail>;
  track(id: string): Promise<Track>;
  /** Many at once. Songs that no longer exist are left out. */
  tracks(ids: string[]): Promise<Track[]>;
  newReleases(): Promise<Album[]>;
  artistsInGenre(genre: string): Promise<Artist[]>;
  albumsInGenre(genre: string): Promise<Album[]>;
}

/** Finds the video that plays a song. */
export interface Player {
  findVideo(track: Track): Promise<string>;
}

export interface Music {
  catalogue: Catalogue;
  player: Player;
}

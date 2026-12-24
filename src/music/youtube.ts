import { HttpError } from '../errors';
import { cached } from './cache';
import { fetchJson, ServiceError } from './fetch-json';
import type { Player, Track } from './types';

interface SearchReply {
  items?: { id?: { videoId?: string } }[];
}

/**
 * Finds songs with the official YouTube Data API, which allows 100 searches a day.
 * YouTube lets us remember an answer for up to 30 days, so a song only counts once.
 */
export class YouTubePlayer implements Player {
  constructor(private readonly apiKey: string) {}

  async findVideo(track: Track) {
    if (!this.apiKey) {
      throw new HttpError(503, 'Playing songs is not set up yet: the server needs a YouTube key.');
    }
    return cached(`youtube:${track.id}`, 29, () => this.search(track));
  }

  private async search(track: Track) {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.search = new URLSearchParams({
      part: 'id',
      type: 'video',
      videoCategoryId: '10', // music
      videoEmbeddable: 'true',
      videoSyndicated: 'true', // playable outside youtube.com
      maxResults: '1',
      q: `${track.name} ${track.artists.map((artist) => artist.name).join(' ')}`,
    }).toString();

    let reply: SearchReply;
    try {
      reply = (await fetchJson('YouTube', url, {
        headers: { 'X-Goog-Api-Key': this.apiKey },
      })) as SearchReply;
    } catch (error) {
      if (error instanceof ServiceError && /quota|rateLimit/i.test(error.body)) {
        throw new HttpError(
          429,
          'Zupe has used up its song lookups for today. Songs played before still work.',
        );
      }
      throw error;
    }
    const videoId = reply.items?.[0]?.id?.videoId;
    if (!videoId) throw new HttpError(404, 'YouTube has no video for this song.');
    return videoId;
  }
}

import { HttpError } from '../errors';
import { cached } from './cache';
import { fetchJson, ServiceError } from './fetch-json';
import type { Player, Track } from './types';

interface DetailsReply {
  items?: { id: string; contentDetails?: { duration?: string } }[];
}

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
      maxResults: '5',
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
    const found = (reply.items ?? []).flatMap((item) => item.id?.videoId ?? []);
    if (found.length === 0) throw new HttpError(404, 'YouTube has no video for this song.');
    return this.bestLength(found, track.duration_ms / 1000);
  }

  /** The first video about as long as the song, which skips teasers and hour-long loops. */
  private async bestLength(videoIds: string[], seconds: number) {
    const url = new URL('https://www.googleapis.com/youtube/v3/videos');
    // This doesn't count towards the 100 searches a day.
    url.search = new URLSearchParams({
      part: 'contentDetails',
      id: videoIds.join(','),
    }).toString();
    try {
      const reply = (await fetchJson('YouTube', url, {
        headers: { 'X-Goog-Api-Key': this.apiKey },
      })) as DetailsReply;
      const lengths = new Map(
        reply.items?.map((item) => [item.id, toSeconds(item.contentDetails?.duration)]),
      );
      const close = videoIds.find((id) => Math.abs((lengths.get(id) ?? 0) - seconds) <= 15);
      return close ?? videoIds[0];
    } catch {
      return videoIds[0]; // already logged, and the first result is usually right
    }
  }
}

/** "PT4M27S" is how YouTube writes 4 minutes and 27 seconds. */
function toSeconds(duration = '') {
  const [, hours, minutes, seconds] = duration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/) ?? [];
  return Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60 + Number(seconds ?? 0);
}

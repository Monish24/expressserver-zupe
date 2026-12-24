import { config } from '../config';
import { demoMusic } from './demo';
import { SpotifyCatalogue } from './spotify';
import type { Music } from './types';
import { YouTubePlayer } from './youtube';

export function createMusic(): Music {
  if (config.demo) return demoMusic;
  return {
    catalogue: new SpotifyCatalogue(
      config.spotifyClientId,
      config.spotifyClientSecret,
      config.spotifyMarket,
    ),
    player: new YouTubePlayer(config.youtubeApiKey),
  };
}

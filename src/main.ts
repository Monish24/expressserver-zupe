import { createApp } from './app';
import { config } from './config';
import { connectToDB } from './database';
import { createMusic } from './music';

async function main() {
  await connectToDB();
  const app = createApp({ music: createMusic() });

  app.listen(config.port, (error) => {
    if (error) throw error;
    console.log(`Zupe server started on http://127.0.0.1:${config.port}`);
    if (config.demo) {
      console.log('Demo mode: the songs are made up and every song plays the same video.');
    } else if (!config.spotifyClientId || !config.spotifyClientSecret) {
      console.log('The Spotify keys are not set, so there are no songs yet. See .env.example.');
    } else if (!config.youtubeApiKey) {
      console.log('YOUTUBE_API_KEY is not set, so songs can be found but not played.');
    }
  });
}

main().catch((error) => {
  console.error('Zupe could not start:', error);
  process.exit(1);
});

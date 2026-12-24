import 'dotenv/config';

const env = process.env;

/** Every setting the server reads. See .env.example for what each one is. */
export const config = {
  port: Number(env.PORT) || 3000,
  production: env.NODE_ENV === 'production',
  trustProxy: Number(env.TRUST_PROXY) || 0,

  // Made-up songs, no keys and no network. Also: npm run demo
  demo: env.ZUPE_DEMO === '1' || process.argv.includes('--demo'),

  mysqlUrl: env.MYSQL_URL || '',
  sqliteFile: env.SQLITE_FILE || 'zupe.sqlite',

  gmailUser: env.GMAIL_USER || '',
  gmailAppPassword: env.GMAIL_APP_PASSWORD || '',

  youtubeApiKey: env.YOUTUBE_API_KEY || '',
  spotifyClientId: env.SPOTIFY_CLIENT_ID || '',
  spotifyClientSecret: env.SPOTIFY_CLIENT_SECRET || '',
  spotifyMarket: env.SPOTIFY_MARKET || 'IN',
};

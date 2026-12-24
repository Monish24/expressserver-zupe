import express from 'express';
import { config } from './config';
import { HttpError, sendError } from './errors';
import type { Music } from './music/types';
import { sendMail, type SendMail } from './mail';
import { registerAllRoutes } from './routes';

export interface AppOptions {
  music: Music;
  /** null means no mail account is set up, which skips the email step of sign-up. */
  mail?: SendMail | null;
}

export function createApp({ music, mail = sendMail }: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(express.json({ limit: '20kb' }));

  registerAllRoutes(app, music, mail);

  app.use(() => {
    throw new HttpError(404, 'There is nothing at this address.');
  });
  app.use(sendError);
  return app;
}

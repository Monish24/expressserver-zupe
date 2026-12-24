import type { Express } from 'express';
import type { SendMail } from '../mail';
import type { Music } from '../music/types';
import { musicApi } from './api/music';
import { prefs } from './api/preferences';
import { loginApi } from './auth/login';
import { signupApi } from './auth/signup';
import { ulib } from './lib/library';
import { otp } from './otpmanage/otp';

export function registerAllRoutes(app: Express, music: Music, mail: SendMail | null) {
  signupApi(app, mail !== null);
  loginApi(app);
  otp(app, mail);
  prefs(app);
  musicApi(app, music);
  ulib(app, music);
}

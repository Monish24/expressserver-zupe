import request from 'supertest';
import { createApp, type AppOptions } from '../src/app';
import { demoMusic } from '../src/music/demo';

export const testApp = (options: Partial<AppOptions> = {}) =>
  createApp({ music: demoMusic, mail: null, ...options });

export type TestApp = ReturnType<typeof testApp>;

let people = 0;
export const person = () => ({
  fullname: 'Test Person',
  email: `person${++people}.${Date.now()}@example.com`,
  password: 'correct horse 1',
  birthday: '2000-02-29',
  gender: 'other',
});

/** A browser (it keeps cookies) that has just signed up. */
export async function signedUp(app: TestApp, details = person()) {
  const browser = request.agent(app);
  await browser.post('/auth/signup').send(details).expect(201);
  return browser;
}

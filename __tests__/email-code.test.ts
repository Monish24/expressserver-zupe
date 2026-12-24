import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectToDB, disconnectDB } from '../src/database';
import { person, testApp } from './helpers';

beforeAll(() => connectToDB(':memory:'));
afterAll(disconnectDB);

/** An app whose emails land in `inbox` instead of being sent. */
function appWithInbox() {
  const inbox: { to: string; code: string }[] = [];
  const app = testApp({
    mail: async (to, _subject, text) => {
      inbox.push({ to, code: text.match(/\d{6}/)![0] });
    },
  });
  return { app, inbox };
}

it('needs no code when no mail account is set up', async () => {
  const app = testApp();
  const { email } = person();
  await request(app).post('/auth/otp/send').send({ email }).expect(200, { required: false });
  await request(app).post('/auth/otp/verify').send({ email }).expect(200, { valid: true });
});

it('signs up with the emailed code', async () => {
  const { app, inbox } = appWithInbox();
  const details = person();
  const browser = request.agent(app);

  await browser.post('/auth/signup').send(details).expect(403);
  await browser.post('/auth/otp/send').send(details).expect(200, { required: true });
  expect(inbox[0].to).toBe(details.email);
  await browser
    .post('/auth/otp/verify')
    .send({ email: details.email, code: inbox[0].code })
    .expect(200, { valid: true });

  // Someone else, in another browser, can't use the address that was just verified.
  await request(app).post('/auth/signup').send(details).expect(403);
  // Nor can this browser use it for a different address.
  await browser.post('/auth/signup').send(person()).expect(403);

  const signup = await browser.post('/auth/signup').send(details).expect(201);
  expect(signup.body.emailVerified).toBe(true);
});

it('stops accepting a code after five wrong tries', async () => {
  const { app, inbox } = appWithInbox();
  const { email } = person();
  await request(app).post('/auth/otp/send').send({ email }).expect(200);
  const right = inbox[0].code;
  const wrong = right === '000000' ? '111111' : '000000';
  const verify = (code: string) => request(app).post('/auth/otp/verify').send({ email, code });
  for (let i = 0; i < 5; i++) await verify(wrong).expect(200, { valid: false });
  await verify(right).expect(200, { valid: false });
});

it('says so when the email cannot be sent', async () => {
  const app = testApp({ mail: () => Promise.reject(new Error('no internet')) });
  await request(app).post('/auth/otp/send').send(person()).expect(502);
});

it('limits how many codes one address gets', async () => {
  const { app } = appWithInbox();
  const { email } = person();
  const send = () => request(app).post('/auth/otp/send').send({ email });
  for (let i = 0; i < 5; i++) await send().expect(200);
  await send().expect(429);
});

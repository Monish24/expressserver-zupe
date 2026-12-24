import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectToDB, disconnectDB, findUserByEmail } from '../src/database';
import { person, signedUp, testApp } from './helpers';

beforeAll(() => connectToDB(':memory:'));
afterAll(disconnectDB);

it('signs up, logs out and logs back in', async () => {
  const app = testApp();
  const details = person();
  const browser = request.agent(app);

  const signup = await browser.post('/auth/signup').send(details).expect(201);
  expect(signup.body).toEqual({
    uid: expect.any(String),
    fullname: details.fullname,
    email: details.email,
    emailVerified: false,
    hasPreferences: false,
  });
  expect(signup.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Lax/);

  await browser.get('/auth/me').expect(200, signup.body);
  await browser.post('/auth/logout').expect(204);
  await browser.get('/auth/me').expect(401, { error: 'Please log in first.' });

  await browser
    .post('/auth/login')
    .send({ email: details.email.toUpperCase(), password: details.password })
    .expect(200, signup.body);
  await browser.get('/auth/me').expect(200);
});

it('logging out ends the session even for a copied cookie', async () => {
  const app = testApp();
  const signup = await request(app).post('/auth/signup').send(person()).expect(201);
  const cookie = signup.headers['set-cookie'][0].split(';')[0];
  await request(app).get('/auth/me').set('Cookie', cookie).expect(200);
  await request(app).post('/auth/logout').set('Cookie', cookie).expect(204);
  await request(app).get('/auth/me').set('Cookie', cookie).expect(401);
});

it('stores passwords scrambled and birthdays exactly', async () => {
  const details = person();
  await signedUp(testApp(), details);
  const user = await findUserByEmail(details.email);
  expect(user?.passwordHash).not.toContain(details.password);
  expect(user?.birthday).toBe('2000-02-29');
});

it('answers the same for a wrong password and an unknown email', async () => {
  const app = testApp();
  const details = person();
  await signedUp(app, details);
  for (const email of [details.email, 'nobody@example.com']) {
    await request(app)
      .post('/auth/login')
      .send({ email, password: 'wrong' })
      .expect(401, { error: 'Wrong email or password.' });
  }
});

it('slows down password guessing', async () => {
  const app = testApp();
  const guess = () =>
    request(app).post('/auth/login').send({ email: 'someone@example.com', password: 'guess' });
  for (let i = 0; i < 20; i++) await guess().expect(401);
  expect((await guess().expect(429)).body.error).toMatch(/Too many/);
});

it('allows one account per email, even for two sign-ups at once', async () => {
  const app = testApp();
  const details = person();
  const signUp = () => request(app).post('/auth/signup').send(details);
  const statuses = (await Promise.all([signUp(), signUp()])).map((reply) => reply.status);
  expect(statuses.sort()).toEqual([201, 409]);
  await signUp().expect(409);
});

it('lets two people have the same name', async () => {
  const app = testApp();
  await signedUp(app, person());
  await signedUp(app, person());
});

it.each([
  [{ fullname: '' }],
  [{ email: 'not-an-email' }],
  [{ email: ['a@example.com'] }],
  [{ password: 'short' }],
  [{ birthday: '2001-02-30' }],
  [{ birthday: '2999-01-01' }],
])('refuses a sign-up with %j', async (wrong) => {
  const reply = await request(testApp())
    .post('/auth/signup')
    .send({ ...person(), ...wrong })
    .expect(400);
  expect(reply.body.error).toEqual(expect.any(String));
});

it('answers broken requests and unknown addresses with a readable error', async () => {
  const app = testApp();
  const broken = await request(app)
    .post('/auth/login')
    .set('Content-Type', 'application/json')
    .send('{oops')
    .expect(400);
  expect(broken.body.error).toEqual(expect.any(String));
  await request(app).post('/auth/login').expect(400);
  expect((await request(app).get('/nowhere').expect(404)).body.error).toEqual(expect.any(String));
});

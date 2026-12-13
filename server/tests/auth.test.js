const request = require('supertest');
const { startApp, auth } = require('./helpers');

let ctx;
beforeAll(async () => { ctx = await startApp(); });
afterAll(() => ctx.close());

describe('registration and login', () => {
  test('registers a user and puts them in #general', async () => {
    const alice = await ctx.register('alice');
    expect(alice.status).toBe(201);
    expect(alice.token).toBeTruthy();

    const rooms = await request(ctx.app).get('/api/rooms').set(auth(alice));
    expect(rooms.body.map((r) => r.name)).toEqual(['general']);
  });

  test('rejects bad input', async () => {
    const res = await request(ctx.app).post('/api/auth/register').send({ username: 'a!', password: '123' });
    expect(res.statusCode).toBe(400);
    expect(res.body.errors).toHaveLength(2);
  });

  test('usernames are unique regardless of capital letters', async () => {
    const res = await request(ctx.app).post('/api/auth/register').send({ username: 'ALICE', password: 'secret123' });
    expect(res.statusCode).toBe(409);
  });

  test('logs in with the right password only', async () => {
    const ok = await request(ctx.app).post('/api/auth/login').send({ username: 'Alice', password: 'secret123' });
    expect(ok.statusCode).toBe(200);
    expect(ok.body.user.username).toBe('alice');
    const bad = await request(ctx.app).post('/api/auth/login').send({ username: 'alice', password: 'nope-nope' });
    expect(bad.statusCode).toBe(401);
  });

  test('protected routes need a valid token', async () => {
    expect((await request(ctx.app).get('/api/rooms')).statusCode).toBe(401);
    expect((await request(ctx.app).get('/api/rooms').set('Authorization', 'Bearer junk')).statusCode).toBe(401);
    const alice = await request(ctx.app).post('/api/auth/login').send({ username: 'alice', password: 'secret123' });
    const me = await request(ctx.app).get('/api/auth/me').set('Authorization', `Bearer ${alice.body.token}`);
    expect(me.body.username).toBe('alice');
  });

  test('bad JSON gets a 400 and unknown routes a 404; password is never returned', async () => {
    const bad = await request(ctx.app).post('/api/auth/login').set('Content-Type', 'application/json').send('{oops');
    expect(bad.statusCode).toBe(400);
    expect((await request(ctx.app).get('/api/nothing')).statusCode).toBe(404);
    const alice = await request(ctx.app).post('/api/auth/login').send({ username: 'alice', password: 'secret123' });
    expect(JSON.stringify(alice.body)).not.toMatch(/password/i);
  });
});

const request = require('supertest');

// Running the script fills the (in-memory) database
require('../seed');
const { createApp } = require('../app');
const { app, io } = createApp();

afterAll(() => io.close());

async function login(username) {
  const res = await request(app).post('/api/auth/login').send({ username, password: 'password123' });
  return { token: res.body.token, status: res.statusCode };
}
const rooms = async (token) => (await request(app).get('/api/rooms').set('Authorization', `Bearer ${token}`)).body;

describe('demo data', () => {
  test('all four demo users can log in', async () => {
    for (const name of ['alice', 'bob', 'carol', 'dave']) expect((await login(name)).status).toBe(200);
  });

  test('alice sees her rooms with the planned unread badges', async () => {
    const list = await rooms((await login('alice')).token);
    const byName = Object.fromEntries(list.map((r) => [r.name, r]));
    expect(Object.keys(byName).sort()).toEqual(['bob', 'carol', 'design-team', 'general', 'project-alpha', 'random']);
    expect(byName.general.unread_count).toBe(0);
    expect(byName.random.unread_count).toBe(2);
    expect(byName['design-team'].unread_count).toBe(1);
    expect(byName.carol.unread_count).toBe(2);
    expect(byName.bob.unread_count).toBe(0);
    expect(byName.bob.type).toBe('dm');
  });

  test('conversations are in time order and rooms are sorted by latest activity', async () => {
    const { token } = await login('alice');
    const list = await rooms(token);
    const times = list.map((r) => new Date(r.last_message.created_at).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));

    const general = list.find((r) => r.name === 'general');
    const history = (await request(app).get(`/api/rooms/${general.id}/messages`).set('Authorization', `Bearer ${token}`)).body;
    expect(history.messages).toHaveLength(14);
    const stamps = history.messages.map((m) => new Date(m.created_at).getTime());
    expect(stamps).toEqual([...stamps].sort((a, b) => a - b));
    expect(history.messages[0].content).toMatch(/Welcome/);
  });

  test('private rooms stay private', async () => {
    const dave = (await login('dave')).token;
    const names = (await rooms(dave)).map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(['general', 'random', 'project-alpha']));
    expect(names).not.toContain('design-team');
    expect(names).not.toContain('bob');
  });

  test('running the script twice gives the same result', () => {
    jest.isolateModules(() => {
      jest.spyOn(console, 'log').mockImplementation(() => {});
      require('../seed');
      const db = require('../db');
      expect(db.prepare('SELECT COUNT(*) AS n FROM users').get().n).toBe(4);
    });
  });
});

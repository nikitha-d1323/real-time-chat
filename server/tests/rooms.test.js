const request = require('supertest');
const db = require('../db');
const { startApp, auth } = require('./helpers');

let ctx, alice, bob, carol;
const api = () => request(ctx.app);

beforeAll(async () => {
  ctx = await startApp();
  alice = await ctx.register('alice');
  bob = await ctx.register('bob');
  carol = await ctx.register('carol');
});
afterAll(() => ctx.close());

const generalId = async (user) => (await api().get('/api/rooms').set(auth(user))).body.find((r) => r.name === 'general').id;

describe('rooms', () => {
  test('creates a public room, normalizes the name and rejects duplicates', async () => {
    const res = await api().post('/api/rooms').set(auth(alice)).send({ name: '  Dev Team ' });
    expect(res.statusCode).toBe(201);
    expect(res.body.name).toBe('dev-team');
    expect((await api().post('/api/rooms').set(auth(bob)).send({ name: 'DEV-team' })).statusCode).toBe(409);
    expect((await api().post('/api/rooms').set(auth(bob)).send({ name: 'x' })).statusCode).toBe(400);
  });

  test('browse lists public rooms with member counts and joined flag', async () => {
    const res = await api().get('/api/rooms/browse').set(auth(bob));
    const byName = Object.fromEntries(res.body.map((r) => [r.name, r]));
    expect(byName.general).toMatchObject({ joined: true, member_count: 3 });
    expect(byName['dev-team']).toMatchObject({ joined: false, member_count: 1 });
    expect(byName.random.joined).toBe(false);
  });

  test('join and leave', async () => {
    const dev = (await api().get('/api/rooms/browse').set(auth(bob))).body.find((r) => r.name === 'dev-team');
    expect((await api().get(`/api/rooms/${dev.id}/messages`).set(auth(bob))).statusCode).toBe(404);

    const joined = await api().post(`/api/rooms/${dev.id}/join`).set(auth(bob));
    expect(joined.statusCode).toBe(200);
    expect((await api().get(`/api/rooms/${dev.id}/members`).set(auth(bob))).body.map((m) => m.username)).toEqual(['alice', 'bob']);

    expect((await api().post(`/api/rooms/${dev.id}/leave`).set(auth(bob))).statusCode).toBe(204);
    expect((await api().get(`/api/rooms/${dev.id}/messages`).set(auth(bob))).statusCode).toBe(404);
  });
});

describe('direct messages', () => {
  let dm;

  test('starts a DM, reopening it returns the same room', async () => {
    const first = await api().post('/api/dm').set(auth(alice)).send({ user_id: bob.id });
    expect(first.statusCode).toBe(201);
    dm = first.body;
    expect(dm).toMatchObject({ type: 'dm', name: 'bob' });
    expect(dm.dm_user.username).toBe('bob');

    const again = await api().post('/api/dm').set(auth(bob)).send({ user_id: alice.id });
    expect(again.statusCode).toBe(200);
    expect(again.body.id).toBe(dm.id);
    expect(again.body.name).toBe('alice');
  });

  test('cannot DM yourself or a missing user', async () => {
    expect((await api().post('/api/dm').set(auth(alice)).send({ user_id: alice.id })).statusCode).toBe(400);
    expect((await api().post('/api/dm').set(auth(alice)).send({ user_id: 9999 })).statusCode).toBe(404);
  });

  test('a third person cannot see or write in the DM', async () => {
    expect((await api().get(`/api/rooms/${dm.id}/messages`).set(auth(carol))).statusCode).toBe(404);
    expect((await api().post(`/api/rooms/${dm.id}/messages`).set(auth(carol)).send({ content: 'hi' })).statusCode).toBe(404);
    expect((await api().post(`/api/rooms/${dm.id}/join`).set(auth(carol))).statusCode).toBe(404);
  });
});

describe('messages', () => {
  let gid;
  beforeAll(async () => { gid = await generalId(alice); });

  test('sends and validates messages', async () => {
    const ok = await api().post(`/api/rooms/${gid}/messages`).set(auth(alice)).send({ content: '  hello world  ' });
    expect(ok.statusCode).toBe(201);
    expect(ok.body.message).toMatchObject({ content: 'hello world', username: 'alice', room_id: gid, deleted: false });
    expect(ok.body.message.created_at).toMatch(/^\d{4}-\d\d-\d\dT[\d:]+Z$/);

    expect((await api().post(`/api/rooms/${gid}/messages`).set(auth(alice)).send({ content: '   ' })).statusCode).toBe(400);
    expect((await api().post(`/api/rooms/${gid}/messages`).set(auth(alice)).send({ content: 'x'.repeat(2001) })).statusCode).toBe(400);
  });

  test('text is stored exactly as typed (the browser escapes it when showing)', async () => {
    const res = await api().post(`/api/rooms/${gid}/messages`).set(auth(alice)).send({ content: '<b>bold</b> & "quotes"' });
    expect(res.body.message.content).toBe('<b>bold</b> & "quotes"');
  });

  test('history is paged: newest page first, "before" loads older messages', async () => {
    const insert = db.prepare('INSERT INTO messages (room_id, user_id, content) VALUES (?, ?, ?)');
    for (let i = 1; i <= 40; i++) insert.run(gid, bob.id, `bulk ${i}`);

    const page1 = (await api().get(`/api/rooms/${gid}/messages?limit=15`).set(auth(carol))).body;
    expect(page1.messages).toHaveLength(15);
    expect(page1.has_more).toBe(true);
    expect(page1.messages[14].content).toBe('bulk 40');
    expect(page1.messages[0].content).toBe('bulk 26');

    const page2 = (await api().get(`/api/rooms/${gid}/messages?limit=15&before=${page1.messages[0].id}`).set(auth(carol))).body;
    expect(page2.messages[14].content).toBe('bulk 25');
    expect(page2.messages[0].content).toBe('bulk 11');

    const all = (await api().get(`/api/rooms/${gid}/messages?limit=100`).set(auth(carol))).body;
    expect(all.messages).toHaveLength(42);
    expect(all.has_more).toBe(false);
    expect(all.messages.map((m) => m.id)).toEqual([...all.messages.map((m) => m.id)].sort((a, b) => a - b));
    expect((await api().get(`/api/rooms/${gid}/messages?before=abc`).set(auth(carol))).statusCode).toBe(400);
  });

  test('unread counts only include other people\'s messages and reset when read', async () => {
    const before = (await api().get('/api/rooms').set(auth(carol))).body.find((r) => r.id === gid);
    expect(before.unread_count).toBe(42);
    expect(before.last_message.content).toBe('bulk 40');

    // the sender never has unread messages from themselves
    const mine = (await api().get('/api/rooms').set(auth(alice))).body.find((r) => r.id === gid);
    expect(mine.unread_count).toBe(40);

    const read = await api().post(`/api/rooms/${gid}/read`).set(auth(carol)).send({});
    expect(read.statusCode).toBe(200);
    const after = (await api().get('/api/rooms').set(auth(carol))).body.find((r) => r.id === gid);
    expect(after.unread_count).toBe(0);
  });

  test('reading up to a message leaves later ones unread', async () => {
    const first = (await api().get(`/api/rooms/${gid}/messages?limit=100`).set(auth(bob))).body.messages[0];
    await api().post(`/api/rooms/${gid}/read`).set(auth(bob)).send({ message_id: first.id });
    const room = (await api().get('/api/rooms').set(auth(bob))).body.find((r) => r.id === gid);
    expect(room.unread_count).toBe(1); // alice's second message; the other 40 are bob's own
  });

  test('joining a room late does not make old history unread', async () => {
    const dev = (await api().get('/api/rooms/browse').set(auth(alice))).body.find((r) => r.name === 'dev-team');
    await api().post(`/api/rooms/${dev.id}/messages`).set(auth(alice)).send({ content: 'old news' });
    await api().post(`/api/rooms/${dev.id}/join`).set(auth(carol));
    const room = (await api().get('/api/rooms').set(auth(carol))).body.find((r) => r.id === dev.id);
    expect(room.unread_count).toBe(0);
    await api().post(`/api/rooms/${dev.id}/leave`).set(auth(carol));
  });

  test('rooms are sorted by latest activity', async () => {
    const dm = (await api().post('/api/dm').set(auth(alice)).send({ user_id: bob.id })).body;
    await api().post(`/api/rooms/${dm.id}/messages`).set(auth(alice)).send({ content: 'psst' });
    const rooms = (await api().get('/api/rooms').set(auth(bob))).body;
    expect(rooms[0].id).toBe(dm.id);
    expect(rooms[0].unread_count).toBe(1);
  });

  test('only the author can delete; deleted messages keep their place but lose their text', async () => {
    const sent = (await api().post(`/api/rooms/${gid}/messages`).set(auth(alice)).send({ content: 'oops' })).body.message;
    expect((await api().delete(`/api/messages/${sent.id}`).set(auth(bob))).statusCode).toBe(403);
    expect((await api().delete(`/api/messages/${sent.id}`).set(auth(alice))).statusCode).toBe(204);
    const last = (await api().get(`/api/rooms/${gid}/messages?limit=1`).set(auth(bob))).body.messages[0];
    expect(last).toMatchObject({ id: sent.id, content: '', deleted: true });
    expect((await api().delete('/api/messages/99999').set(auth(alice))).statusCode).toBe(404);
  });

  test('users list shows everyone', async () => {
    const res = await api().get('/api/users').set(auth(alice));
    expect(res.body.map((u) => u.username)).toEqual(['alice', 'bob', 'carol']);
    expect(res.body[0]).not.toHaveProperty('password_hash');
  });
});

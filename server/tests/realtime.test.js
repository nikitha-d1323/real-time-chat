const request = require('supertest');
const { startApp, auth, waitFor, expectSilence, emitAck } = require('./helpers');

let ctx, alice, bob, carol, dave;
let aSock, bSock, cSock;
let general;
const api = () => request(ctx.app);

beforeAll(async () => {
  ctx = await startApp();
  [alice, bob, carol, dave] = [await ctx.register('alice'), await ctx.register('bob'), await ctx.register('carol'), await ctx.register('dave')];
  general = (await api().get('/api/rooms').set(auth(alice))).body.find((r) => r.name === 'general').id;
  [aSock, bSock, cSock] = [await ctx.connect(alice), await ctx.connect(bob), await ctx.connect(carol)];
});
afterAll(() => ctx.close());

describe('connecting', () => {
  test('connections without a valid token are refused', async () => {
    await expect(ctx.connect({ token: undefined })).rejects.toThrow('Authentication required');
    await expect(ctx.connect({ token: 'junk' })).rejects.toThrow('Authentication required');
  });
});

describe('messages in real time', () => {
  test('a message reaches everyone in the room, including the sender', async () => {
    const forBob = waitFor(bSock, 'message:new');
    const forAlice = waitFor(aSock, 'message:new');
    const ack = await emitAck(aSock, 'message:send', { room_id: general, content: 'hello everyone' });

    expect(ack.ok).toBe(true);
    expect(ack.message.content).toBe('hello everyone');
    expect((await forBob).message).toMatchObject({ content: 'hello everyone', username: 'alice', room_id: general });
    expect((await forAlice).message.id).toBe(ack.message.id);
  });

  test('bad messages get an error answer and nothing is broadcast', async () => {
    const silent = expectSilence(bSock, 'message:new');
    expect(await emitAck(aSock, 'message:send', { room_id: general, content: '   ' })).toMatchObject({ ok: false });
    expect(await emitAck(aSock, 'message:send', { room_id: 9999, content: 'hi' })).toMatchObject({ ok: false, error: 'Room not found' });
    expect(await emitAck(aSock, 'message:send', undefined)).toMatchObject({ ok: false });
    await silent;
  });

  test('messages sent over HTTP are also pushed live', async () => {
    const live = waitFor(cSock, 'message:new');
    await api().post(`/api/rooms/${general}/messages`).set(auth(bob)).send({ content: 'via http' });
    expect((await live).message.content).toBe('via http');
  });

  test('people outside a room do not receive its messages', async () => {
    const room = (await api().post('/api/rooms').set(auth(alice)).send({ name: 'secret-club' })).body;
    const silent = expectSilence(bSock, 'message:new');
    await emitAck(aSock, 'message:send', { room_id: room.id, content: 'members only' });
    await silent;
    expect(await emitAck(bSock, 'message:send', { room_id: room.id, content: 'let me in' })).toMatchObject({ ok: false });
  });

  test('joining a room starts the live feed, leaving stops it', async () => {
    const room = (await api().get('/api/rooms/browse').set(auth(carol))).body.find((r) => r.name === 'secret-club');
    await api().post(`/api/rooms/${room.id}/join`).set(auth(carol));

    const live = waitFor(cSock, 'message:new');
    await emitAck(aSock, 'message:send', { room_id: room.id, content: 'welcome carol' });
    expect((await live).message.content).toBe('welcome carol');

    await api().post(`/api/rooms/${room.id}/leave`).set(auth(carol));
    const silent = expectSilence(cSock, 'message:new');
    await emitAck(aSock, 'message:send', { room_id: room.id, content: 'carol left' });
    await silent;
  });

  test('deleting a message tells the room', async () => {
    const sent = (await emitAck(aSock, 'message:send', { room_id: general, content: 'delete me' })).message;
    const gone = waitFor(bSock, 'message:deleted');
    await api().delete(`/api/messages/${sent.id}`).set(auth(alice));
    expect(await gone).toEqual({ room_id: general, message_id: sent.id });
  });
});

describe('typing, presence and read state', () => {
  test('typing is shown to others but not to the typist', async () => {
    const seen = waitFor(bSock, 'typing');
    const self = expectSilence(aSock, 'typing');
    await emitAck(aSock, 'typing:start', { room_id: general });
    expect(await seen).toMatchObject({ room_id: general, user_id: alice.id, username: 'alice', typing: true });
    await self;

    const stopped = waitFor(bSock, 'typing');
    await emitAck(aSock, 'typing:stop', { room_id: general });
    expect((await stopped).typing).toBe(false);
  });

  test('typing in a room you are not in is refused', async () => {
    const room = (await api().get('/api/rooms/browse').set(auth(alice))).body.find((r) => r.name === 'secret-club');
    expect(await emitAck(cSock, 'typing:start', { room_id: room.id })).toMatchObject({ ok: false });
  });

  test('presence: others are told when someone comes online and goes offline', async () => {
    const online = waitFor(bSock, 'presence');
    const dSock = await ctx.connect(dave);
    expect(await online).toEqual({ user_id: dave.id, online: true });
    expect((await api().get('/api/users').set(auth(alice))).body.find((u) => u.username === 'dave').online).toBe(true);

    const offline = waitFor(bSock, 'presence');
    dSock.disconnect();
    const event = await offline;
    expect(event).toMatchObject({ user_id: dave.id, online: false });
    expect(event.last_seen).toMatch(/Z$/);
    expect((await api().get('/api/users').set(auth(alice))).body.find((u) => u.username === 'dave').online).toBe(false);
  });

  test('a second tab does not repeat "online", and the user stays online until the last tab closes', async () => {
    const firstOnline = waitFor(bSock, 'presence');
    const tab1 = await ctx.connect(dave);
    expect((await firstOnline).online).toBe(true);

    const quiet = expectSilence(bSock, 'presence', 400);
    const tab2 = await ctx.connect(dave);
    await quiet;

    const stillOnline = expectSilence(bSock, 'presence', 400);
    tab1.disconnect();
    await stillOnline;

    const offline = waitFor(bSock, 'presence');
    tab2.disconnect();
    expect((await offline).online).toBe(false);
  });

  test('marking a room read updates all of that person\'s tabs', async () => {
    await emitAck(aSock, 'message:send', { room_id: general, content: 'unread for bob' });
    const bobTab2 = await ctx.connect(bob);

    const synced = waitFor(bobTab2, 'room:read');
    const ack = await emitAck(bSock, 'room:read', { room_id: general });
    expect(ack.ok).toBe(true);
    expect(await synced).toMatchObject({ room_id: general });
    const room = (await api().get('/api/rooms').set(auth(bob))).body.find((r) => r.id === general);
    expect(room.unread_count).toBe(0);
  });
});

describe('direct messages in real time', () => {
  test('the other person is notified of a new conversation and receives messages privately', async () => {
    const notice = waitFor(bSock, 'room:new');
    const dm = (await api().post('/api/dm').set(auth(alice)).send({ user_id: bob.id })).body;
    const { room } = await notice;
    expect(room).toMatchObject({ id: dm.id, type: 'dm', name: 'alice' });

    const forBob = waitFor(bSock, 'message:new');
    const silent = expectSilence(cSock, 'message:new');
    await emitAck(aSock, 'message:send', { room_id: dm.id, content: 'just us' });
    expect((await forBob).message.content).toBe('just us');
    await silent;

    // Bob can answer straight away, because his open tabs were subscribed
    const back = waitFor(aSock, 'message:new');
    await emitAck(bSock, 'message:send', { room_id: dm.id, content: 'got it' });
    expect((await back).message.content).toBe('got it');
  });
});

describe('flood protection', () => {
  test('too many messages in a short time are refused', async () => {
    const eSock = await ctx.connect(await ctx.register('erin'));
    const erinRooms = (await api().get('/api/rooms').set(auth({ token: eSock.auth.token }))).body;
    const room = erinRooms.find((r) => r.name === 'general').id;

    process.env.MESSAGE_LIMIT = '3';
    try {
      const results = [];
      for (let i = 0; i < 5; i++) results.push(await emitAck(eSock, 'message:send', { room_id: room, content: `spam ${i}` }));
      expect(results.map((r) => r.ok)).toEqual([true, true, true, false, false]);
      expect(results[3].error).toMatch(/too fast/i);
    } finally {
      delete process.env.MESSAGE_LIMIT;
    }
  });
});

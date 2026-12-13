// A quick proof that real-time chat works. Start the server first (npm run dev), then run:  npm run demo
// It signs in two people, connects both over WebSockets, and lets them talk.
require('dotenv').config({ quiet: true });
const { io } = require('socket.io-client');

const BASE = `http://localhost:${process.env.PORT || 5000}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (who, text) => console.log(`  ${who.padEnd(11)} ${text}`);

async function post(path, body, token) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function signIn(username) {
  const password = 'demo-password';
  let res = await post('/api/auth/register', { username, password });
  if (res.status === 409) res = await post('/api/auth/login', { username, password });
  if (!res.data.token) throw new Error(`Could not sign in ${username}: ${JSON.stringify(res.data)}`);
  return res.data;
}

const connect = (token) =>
  new Promise((resolve, reject) => {
    const socket = io(BASE, { auth: { token }, transports: ['websocket'] });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });

const send = (socket, room_id, content) =>
  new Promise((resolve) => socket.emit('message:send', { room_id, content }, resolve));

async function main() {
  console.log(`\nChecking the chat server at ${BASE} ...\n`);
  const alice = await signIn('demo_alice');
  const bob = await signIn('demo_bob');
  log('demo_alice', `signed in (user #${alice.user.id})`);
  log('demo_bob', `signed in (user #${bob.user.id})`);

  const bobSocket = await connect(bob.token);
  const aliceSocket = await connect(alice.token);
  log('both', 'connected over a WebSocket');

  bobSocket.on('presence', (p) => p.user_id === alice.user.id && log('demo_bob', `sees demo_alice go ${p.online ? 'online' : 'offline'}`));
  bobSocket.on('typing', (t) => log('demo_bob', `sees "${t.username} is ${t.typing ? 'typing...' : 'done typing'}"`));
  bobSocket.on('message:new', ({ message }) => log('demo_bob', `received: "${message.content}" from ${message.username}`));
  aliceSocket.on('message:new', ({ message }) => message.user_id === bob.user.id && log('demo_alice', `received: "${message.content}" from ${message.username}`));

  const general = (await (await fetch(`${BASE}/api/rooms`, { headers: { Authorization: `Bearer ${alice.token}` } })).json())
    .find((r) => r.name === 'general');

  console.log('\n  --- chatting in #general ---');
  aliceSocket.emit('typing:start', { room_id: general.id });
  await wait(300);
  const sent = await send(aliceSocket, general.id, 'Hello Bob, can you see this instantly?');
  if (!sent.ok) throw new Error(sent.error);
  aliceSocket.emit('typing:stop', { room_id: general.id });
  await wait(300);
  await send(bobSocket, general.id, 'Yes! It arrived in real time.');
  await wait(400);

  console.log('\n  --- a private message ---');
  const dm = await post('/api/dm', { user_id: bob.user.id }, alice.token);
  await send(aliceSocket, dm.data.id, 'This one is just between us.');
  await wait(300);

  aliceSocket.disconnect();
  await wait(300);
  bobSocket.disconnect();
  console.log('\n  Real-time chat works.\n');
}

main().then(() => process.exit(0)).catch((err) => {
  console.error('\n  The demo could not finish:', err.message);
  console.error('  Is the server running? Start it with:  npm run dev\n');
  process.exit(1);
});

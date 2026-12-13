const request = require('supertest');
const { io: connectClient } = require('socket.io-client');
const { createApp } = require('../app');

// Starts the real server (REST + sockets) on a free port
async function startApp() {
  const { app, server, io } = createApp();
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const sockets = [];

  return {
    app,
    url: `http://localhost:${port}`,

    async register(username) {
      const res = await request(app).post('/api/auth/register').send({ username, password: 'secret123' });
      return { ...res.body.user, token: res.body.token, status: res.statusCode };
    },

    // Opens a WebSocket connection as this user
    connect(user) {
      return new Promise((resolve, reject) => {
        const socket = connectClient(`http://localhost:${port}`, {
          auth: { token: user.token },
          transports: ['websocket'],
          reconnection: false,
        });
        sockets.push(socket);
        socket.on('connect', () => resolve(socket));
        socket.on('connect_error', reject);
      });
    },

    async close() {
      sockets.forEach((s) => s.disconnect());
      await new Promise((resolve) => io.close(resolve));
    },
  };
}

const auth = (user) => ({ Authorization: `Bearer ${user.token}` });

// Resolves with the payload of the next event, or fails after a timeout
const waitFor = (socket, event, ms = 2000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${event}"`)), ms);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

// Passes only if the event does NOT arrive
const expectSilence = (socket, event, ms = 300) =>
  new Promise((resolve, reject) => {
    const handler = () => reject(new Error(`Did not expect "${event}"`));
    socket.once(event, handler);
    setTimeout(() => {
      socket.off(event, handler);
      resolve();
    }, ms);
  });

// Emits an event and resolves with the server's answer
const emitAck = (socket, event, payload) => new Promise((resolve) => socket.emit(event, payload, resolve));

module.exports = { startApp, auth, waitFor, expectSilence, emitAck };

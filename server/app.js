const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { ChatError } = require('./services/chat');
const { registerSockets } = require('./socket');

// Builds the web server and the socket server. index.js starts it; the tests start it on a free port.
function createApp() {
  const app = express();
  const clientUrl = process.env.CLIENT_URL ? process.env.CLIENT_URL.replace(/\/$/, '') : '*';

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use(cors({ origin: clientUrl }));
  app.use(express.json());

  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: clientUrl } });
  app.set('io', io);
  registerSockets(io);

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/users', require('./routes/users'));
  app.use('/api/rooms', require('./routes/rooms'));
  app.use('/api/dm', require('./routes/dm'));
  app.use('/api/messages', require('./routes/messages'));

  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
  app.use((err, req, res, next) => {
    if (err instanceof ChatError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON in request body' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, server, io };
}

module.exports = { createApp };

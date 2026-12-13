require('dotenv').config({ quiet: true });
const { createApp } = require('./app');

if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET. Add it to server/.env and restart.');
  process.exit(1);
}

const PORT = process.env.PORT || 5000;
const { server } = createApp();

server.on('error', (err) => {
  console.error(
    err.code === 'EADDRINUSE'
      ? `Port ${PORT} is already in use. The backend is probably already running in another terminal.`
      : err.message
  );
  process.exit(1);
});

server.listen(PORT, () => console.log(`Chat server running on http://localhost:${PORT}`));

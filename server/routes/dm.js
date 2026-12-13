const express = require('express');
const { authenticate } = require('../middleware/auth');
const chat = require('../services/chat');
const rt = require('../realtime');

const router = express.Router();
router.use(authenticate);

// Start (or reopen) a private conversation: POST /api/dm { "user_id": 3 }
router.post('/', (req, res) => {
  const io = req.app.get('io');
  const { room, created, otherId } = chat.getOrCreateDm(req.user.id, (req.body || {}).user_id);

  rt.subscribe(io, req.user.id, room.id);
  if (created) {
    rt.subscribe(io, otherId, room.id);
    // Show the new conversation in the other person's list straight away
    io.to(`user:${otherId}`).emit('room:new', { room: chat.roomSummary(otherId, room.id) });
  }
  res.status(created ? 201 : 200).json(room);
});

module.exports = router;

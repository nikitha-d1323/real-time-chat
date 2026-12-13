const express = require('express');
const { authenticate } = require('../middleware/auth');
const chat = require('../services/chat');
const rt = require('../realtime');

const router = express.Router();
router.use(authenticate);

router.get('/', (req, res) => res.json(chat.roomsForUser(req.user.id)));

// Public rooms anyone can join
router.get('/browse', (req, res) => res.json(chat.browseRooms(req.user.id)));

router.post('/', (req, res) => {
  const room = chat.createPublicRoom(req.user.id, (req.body || {}).name);
  rt.subscribe(req.app.get('io'), req.user.id, room.id);
  res.status(201).json(room);
});

router.post('/:id/join', (req, res) => {
  const room = chat.joinRoom(req.user.id, req.params.id);
  rt.subscribe(req.app.get('io'), req.user.id, room.id);
  res.json(room);
});

router.post('/:id/leave', (req, res) => {
  const room = chat.leaveRoom(req.user.id, req.params.id);
  rt.unsubscribe(req.app.get('io'), req.user.id, room.id);
  res.status(204).send();
});

router.get('/:id/members', (req, res) => res.json(chat.membersOf(req.user.id, req.params.id)));

// ?before=<message id>&limit=30 loads older messages
router.get('/:id/messages', (req, res) => {
  res.json(chat.listMessages(req.user.id, req.params.id, req.query));
});

// Sending also works over plain HTTP (the browser normally uses the socket)
router.post('/:id/messages', (req, res) => {
  const message = chat.createMessage(req.user, req.params.id, (req.body || {}).content);
  rt.emitMessage(req.app.get('io'), message);
  res.status(201).json({ message });
});

router.post('/:id/read', (req, res) => {
  const result = chat.markRead(req.user.id, req.params.id, (req.body || {}).message_id);
  rt.emitRead(req.app.get('io'), req.user.id, result);
  res.json(result);
});

module.exports = router;

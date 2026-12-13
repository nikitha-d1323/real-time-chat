const express = require('express');
const { authenticate } = require('../middleware/auth');
const chat = require('../services/chat');

const router = express.Router();
router.use(authenticate);

// Everyone who has an account, with who is online right now (used to start direct messages)
router.get('/', (req, res) => res.json(chat.listUsers()));

module.exports = router;

const express = require('express');
const { authenticate } = require('../middleware/auth');
const chat = require('../services/chat');
const rt = require('../realtime');

const router = express.Router();
router.use(authenticate);

router.delete('/:id', (req, res) => {
  const result = chat.deleteMessage(req.user, req.params.id);
  rt.emitDeleted(req.app.get('io'), result);
  res.status(204).send();
});

module.exports = router;

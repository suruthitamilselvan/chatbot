const express = require('express');
const {
  listConversations,
  createConversation,
  getConversationMessages,
  updateConversation,
  deleteConversation,
  sendMessage,
  rateMessage,
  translateMessage,
} = require('../controllers/chatController');
const { requireAuth } = require('../middleware/auth');
const { chatLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.use(requireAuth);

router.get('/conversations', listConversations);
router.post('/conversations', createConversation);
router.get('/conversations/:id', getConversationMessages);
router.patch('/conversations/:id', updateConversation);
router.delete('/conversations/:id', deleteConversation);

router.post('/messages', chatLimiter, sendMessage);
router.post('/translate', chatLimiter, translateMessage);
router.patch('/messages/:id/rating', rateMessage);

module.exports = router;

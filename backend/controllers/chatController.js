const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { translateText } = require('../services/aiService');
const { processUserMessage } = require('../services/chatService');

const VALID_CATEGORIES = new Set(['general', 'casual', 'professional', 'creative']);

async function listConversations(req, res, next) {
  try {
    const conversations = await Conversation.find({ userId: req.user._id })
      .sort({ lastMessageAt: -1 })
      .limit(50)
      .lean();

    return res.json({ conversations });
  } catch (err) {
    return next(err);
  }
}

async function createConversation(req, res, next) {
  try {
    const title = (req.body.title || 'New conversation').trim().slice(0, 120) || 'New conversation';
    const category = VALID_CATEGORIES.has(req.body.category)
      ? req.body.category
      : req.user.preferences?.defaultCategory || 'general';

    const conversation = await Conversation.create({
      userId: req.user._id,
      title,
      category,
    });

    return res.status(201).json({ conversation });
  } catch (err) {
    return next(err);
  }
}

async function getConversationMessages(req, res, next) {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    const messages = await Message.find({ conversationId: conversation._id })
      .sort({ createdAt: 1 })
      .lean();

    return res.json({ conversation, messages });
  } catch (err) {
    return next(err);
  }
}

async function updateConversation(req, res, next) {
  try {
    const updates = {};
    if (typeof req.body.title === 'string') {
      const cleaned = req.body.title.trim();
      if (!cleaned) {
        return res.status(400).json({ error: 'Title cannot be empty.' });
      }
      updates.title = cleaned.slice(0, 120);
    }
    if (req.body.category !== undefined) {
      if (!VALID_CATEGORIES.has(req.body.category)) {
        return res.status(400).json({ error: 'Invalid category.' });
      }
      updates.category = req.body.category;
    }

    const conversation = await Conversation.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: updates },
      { new: true }
    );

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    return res.json({ conversation });
  } catch (err) {
    return next(err);
  }
}

async function deleteConversation(req, res, next) {
  try {
    const conversation = await Conversation.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    await Message.deleteMany({ conversationId: conversation._id });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

async function sendMessage(req, res, next) {
  try {
    const { conversationId, content, images, category, language, mode } = req.body;
    if (category && !VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid category.' });
    }

    const result = await processUserMessage({
      user: req.user,
      conversationId,
      content,
      images,
      category,
      language,
      mode,
    });

    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

async function rateMessage(req, res, next) {
  try {
    const { rating, feedbackNote } = req.body;
    if (rating !== null && rating !== 'up' && rating !== 'down') {
      return res.status(400).json({ error: 'Rating must be "up", "down", or null.' });
    }

    const update = { rating };
    if (typeof feedbackNote === 'string') {
      update.feedbackNote = feedbackNote.trim().slice(0, 500);
    }

    const message = await Message.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, role: 'assistant' },
      { $set: update },
      { new: true }
    );

    if (!message) {
      return res.status(404).json({ error: 'Assistant message not found.' });
    }

    return res.json({ message });
  } catch (err) {
    return next(err);
  }
}

async function translateMessage(req, res, next) {
  try {
    const text = (req.body.text || '').trim();
    const targetLanguage = (req.body.targetLanguage || '').trim();

    if (!text) {
      return res.status(400).json({ error: 'Text to translate is required.' });
    }
    if (!targetLanguage || targetLanguage === 'auto') {
      return res.status(400).json({ error: 'Select a target language.' });
    }

    const translatedText = await translateText({ text, targetLanguage });
    return res.json({ translatedText, targetLanguage });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listConversations,
  createConversation,
  getConversationMessages,
  updateConversation,
  deleteConversation,
  sendMessage,
  rateMessage,
  translateMessage,
};

const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { generateReply } = require('./aiService');
const { extractImagePrompt, generateImage } = require('./imageService');
const { retrieveRelevantContext } = require('./ragService');

const CONTEXT_MESSAGE_LIMIT = 20;
const MAX_IMAGES_PER_MESSAGE = 3;
const MAX_IMAGE_DATA_URL_LENGTH = 4 * 1024 * 1024;
const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function sanitizeImages(images) {
  if (!Array.isArray(images)) return [];
  if (images.length > MAX_IMAGES_PER_MESSAGE) {
    const err = new Error(`You can attach up to ${MAX_IMAGES_PER_MESSAGE} images per message.`);
    err.statusCode = 400;
    throw err;
  }

  return images.map((item) => {
    if (typeof item !== 'string' || !IMAGE_DATA_URL_RE.test(item)) {
      const err = new Error('Only PNG, JPEG, WebP, or GIF images are supported.');
      err.statusCode = 400;
      throw err;
    }
    if (item.length > MAX_IMAGE_DATA_URL_LENGTH) {
      const err = new Error('Each attached image must be smaller than 3 MB.');
      err.statusCode = 400;
      throw err;
    }
    return item;
  });
}

function deriveTitle(text) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Image conversation';
  if (cleaned.length <= 48) return cleaned;
  return `${cleaned.slice(0, 45).trimEnd()}...`;
}

async function processUserMessage({
  user,
  conversationId,
  content,
  images = [],
  category,
  language,
  mode = 'chat',
  onDelta,
}) {
  const trimmed = (content || '').trim();
  const validImages = sanitizeImages(images);

  if (!trimmed && validImages.length === 0) {
    const err = new Error('Message content or an image is required.');
    err.statusCode = 400;
    throw err;
  }
  if (trimmed.length > 4000) {
    const err = new Error('Message exceeds the 4,000 character limit.');
    err.statusCode = 400;
    throw err;
  }

  let conversation = null;
  if (conversationId) {
    conversation = await Conversation.findOne({ _id: conversationId, userId: user._id });
    if (!conversation) {
      const err = new Error('Conversation not found.');
      err.statusCode = 404;
      throw err;
    }
  }

  const activeCategory = category || conversation?.category || user.preferences?.defaultCategory || 'general';

  const imagePrompt =
    validImages.length === 0 ? extractImagePrompt(trimmed, mode === 'image') : null;

  let aiResult;
  let assistantImages = [];

  if (imagePrompt) {
    const generated = await generateImage({ prompt: imagePrompt });
    aiResult = {
      content: generated.caption,
      model: generated.model,
      responseTimeMs: generated.responseTimeMs,
      cached: false,
    };
    assistantImages = [generated.imageUrl];
  } else {
    const priorLimit = CONTEXT_MESSAGE_LIMIT - 1;
    const recentDesc = conversation
      ? await Message.find({ conversationId: conversation._id })
          .sort({ createdAt: -1 })
          .limit(priorLimit)
          .select('role content images')
          .lean()
      : [];

    const history = [
      ...recentDesc.reverse(),
      { role: 'user', content: trimmed, images: validImages },
    ];
    const contextChunks = trimmed
      ? await retrieveRelevantContext({ userId: user._id, query: trimmed })
      : [];

    aiResult = await generateReply({
      user,
      messages: history,
      botName: user.preferences?.botName || 'Koogu',
      category: activeCategory,
      language: language || user.preferences?.language || 'auto',
      customInstructions: user.preferences?.customInstructions || '',
      contextChunks,
      onDelta,
    });
  }

  if (!conversation) {
    conversation = await Conversation.create({
      userId: user._id,
      title: deriveTitle(trimmed),
      category: activeCategory,
    });
  } else if (category && category !== conversation.category) {
    conversation.category = category;
  }

  const userMessage = await Message.create({
    conversationId: conversation._id,
    userId: user._id,
    role: 'user',
    content: trimmed,
    images: validImages,
  });

  const assistantMessage = await Message.create({
    conversationId: conversation._id,
    userId: user._id,
    role: 'assistant',
    content: aiResult.content,
    images: assistantImages,
    model: aiResult.model,
    responseTimeMs: aiResult.responseTimeMs,
  });

  if (conversation.title === 'New conversation') {
    conversation.title = deriveTitle(trimmed);
  }
  conversation.lastMessageAt = new Date();
  await conversation.save();

  await User.updateOne({ _id: user._id }, { $set: { lastActiveAt: new Date() } });

  return {
    conversation,
    userMessage,
    assistantMessage,
    cached: aiResult.cached,
  };
}

module.exports = {
  deriveTitle,
  sanitizeImages,
  processUserMessage,
};

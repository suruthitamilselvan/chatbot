const OpenAI = require('openai');
const env = require('../config/env');
const { TOOL_DEFINITIONS, executeToolCall } = require('./integrationService');

const CATEGORY_INSTRUCTIONS = {
  general: 'Be clear, balanced, and practical. Give direct answers without unnecessary filler.',
  casual: 'Keep a warm, conversational, easygoing tone while staying helpful and concise.',
  professional: 'Use a crisp, structured, executive-ready tone suitable for workplace communication.',
  creative: 'Offer imaginative, vivid, and original ideas while staying grounded in the user prompt.',
};

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;
const LIVE_TOOL_HINT_RE = /\b(weather|forecast|temperature|schedule|calendar|remind|event|meeting|search|lookup|wiki|today|tomorrow)\b/i;
const responseCache = new Map();

let cachedClient = null;

function getOpenAIClient() {
  if (!env.openaiApiKey || env.openaiApiKey.startsWith('sk-your-')) {
    const err = new Error('AI API key is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  if (!cachedClient) {
    cachedClient = new OpenAI({
      apiKey: env.openaiApiKey,
      ...(env.openaiBaseUrl ? { baseURL: env.openaiBaseUrl } : {}),
      timeout: 25000,
      maxRetries: 1,
    });
  }
  return cachedClient;
}

function buildSystemPrompt({
  botName = 'Koogu',
  category = 'general',
  language = 'auto',
  customInstructions = '',
  contextChunks = [],
}) {
  const styleNote = CATEGORY_INSTRUCTIONS[category] || CATEGORY_INSTRUCTIONS.general;
  const languageRule =
    language && language !== 'auto'
      ? `Always respond in ${language} unless the user explicitly asks to translate into another language.`
      : 'Respond in the same language the user writes in (support English, Tamil, Hindi, Spanish, French, and other languages naturally).';

  const parts = [
    `You are ${botName}, a conversational AI assistant. ${styleNote}`,
    `Current UTC date/time: ${new Date().toISOString()}.`,
    languageRule,
    'Match the length and depth of your reply to what the user actually asked.',
    'If the user shares a broad topic or says they have doubts without specifics, give a brief, intuitive summary in a few sentences and ask what specific part or problem they want to work through—do not dump long lectures or cheat sheets unasked.',
    'For mathematical expressions, use $...$ for inline math and $$...$$ on separate lines for display equations. Never output raw HTML tags like <br>.',
    'You have tools for live weather, encyclopedic web search, and scheduling Google Calendar events. When creating a calendar event, include the returned Google Calendar link in markdown format like [Add to Google Calendar](url).',
  ];

  const trimmedInstructions = (customInstructions || '').trim();
  if (trimmedInstructions) {
    parts.push(`User preferences for how you respond:\n${trimmedInstructions}`);
  }

  if (contextChunks.length > 0) {
    const contextText = contextChunks
      .map((c) => `[${c.fileName} #${c.chunkIndex + 1}]\n${c.content}`)
      .join('\n\n---\n\n');
    parts.push(
      `Use the following excerpts from the user's uploaded documents when relevant and cite the filename. If the excerpts do not contain the answer, say so clearly before answering from general knowledge.\n\n${contextText}`
    );
  }

  return parts.join('\n\n');
}

function getCacheKey({ model, botName, category, language, prompt }) {
  return `${model}::${botName}::${category}::${language}::${prompt.trim().toLowerCase()}`;
}

function readCache(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.value;
}

function writeCache(key, value) {
  if (responseCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    responseCache.delete(oldestKey);
  }
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function formatMessageForApi(message) {
  const hasImages = Array.isArray(message.images) && message.images.length > 0;
  if (!hasImages) {
    return { role: message.role, content: message.content };
  }

  const parts = [];
  if (message.content) {
    parts.push({ type: 'text', text: message.content });
  } else {
    parts.push({ type: 'text', text: 'Please describe and help with the attached image.' });
  }

  for (const url of message.images) {
    parts.push({ type: 'image_url', image_url: { url } });
  }

  return { role: message.role, content: parts };
}

function mergeStreamToolCalls(toolCallsMap, deltaToolCalls = []) {
  for (let i = 0; i < deltaToolCalls.length; i += 1) {
    const tc = deltaToolCalls[i];
    const idx = tc.index ?? i;
    const existing = toolCallsMap.get(idx) || {
      id: tc.id || `call_${idx}`,
      type: tc.type || 'function',
      function: { name: '', arguments: '' },
    };

    if (tc.id) existing.id = tc.id;
    if (tc.type) existing.type = tc.type;
    if (tc.extra_content) existing.extra_content = tc.extra_content;
    if (tc.function?.name) existing.function.name += tc.function.name;
    if (tc.function?.arguments) existing.function.arguments += tc.function.arguments;

    toolCallsMap.set(idx, existing);
  }
}

async function runChatTurn({ client, model, payloadMessages, temperature, tools, onDelta }) {
  if (typeof onDelta === 'function') {
    const stream = await client.chat.completions.create({
      model,
      messages: payloadMessages,
      temperature,
      ...(tools ? { tools } : {}),
      stream: true,
    });

    let content = '';
    let resolvedModel = model;
    const toolCallsMap = new Map();

    for await (const chunk of stream) {
      if (chunk.model) resolvedModel = chunk.model;
      const choice = chunk.choices?.[0];
      const deltaText = choice?.delta?.content || '';
      if (deltaText) {
        content += deltaText;
        onDelta(deltaText);
      }
      if (choice?.delta?.tool_calls) {
        mergeStreamToolCalls(toolCallsMap, choice.delta.tool_calls);
      }
    }

    return {
      content: content.trim(),
      toolCalls: Array.from(toolCallsMap.values()),
      resolvedModel,
    };
  }

  const completion = await client.chat.completions.create({
    model,
    messages: payloadMessages,
    temperature,
    ...(tools ? { tools } : {}),
  });

  const msg = completion.choices?.[0]?.message || {};
  return {
    content: (msg.content || '').trim(),
    toolCalls: msg.tool_calls || [],
    resolvedModel: completion.model || model,
  };
}

async function generateReply({
  user,
  messages,
  botName = 'Koogu',
  category = 'general',
  language = 'auto',
  customInstructions = '',
  contextChunks = [],
  onDelta,
}) {
  const startedAt = Date.now();
  const model = env.openaiModel;
  const hasAnyImages = messages.some((m) => Array.isArray(m.images) && m.images.length > 0);
  const lastPrompt = messages[messages.length - 1]?.content || '';
  const canUseCache =
    messages.length === 1 &&
    messages[0].role === 'user' &&
    !hasAnyImages &&
    !customInstructions.trim() &&
    contextChunks.length === 0 &&
    !LIVE_TOOL_HINT_RE.test(lastPrompt);

  if (canUseCache) {
    const cacheKey = getCacheKey({
      model,
      botName,
      category,
      language,
      prompt: lastPrompt,
    });
    const hit = readCache(cacheKey);
    if (hit) {
      if (typeof onDelta === 'function') onDelta(hit);
      return {
        content: hit,
        model,
        responseTimeMs: Date.now() - startedAt,
        cached: true,
      };
    }
  }

  const client = getOpenAIClient();
  const systemPrompt = buildSystemPrompt({
    botName,
    category,
    language,
    customInstructions,
    contextChunks,
  });
  const payloadMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map(formatMessageForApi),
  ];
  const temperature = category === 'creative' ? 0.9 : 0.7;
  const tools = user && !hasAnyImages ? TOOL_DEFINITIONS : undefined;

  try {
    let turn = await runChatTurn({
      client,
      model,
      payloadMessages,
      temperature,
      tools,
      onDelta,
    });

    // Execute up to 2 rounds of external tool calls if requested by the model
    let rounds = 0;
    while (turn.toolCalls.length > 0 && user && rounds < 2) {
      rounds += 1;
      payloadMessages.push({
        role: 'assistant',
        content: turn.content || null,
        tool_calls: turn.toolCalls,
      });

      for (const tc of turn.toolCalls) {
        let parsedArgs = {};
        try {
          parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }
        const toolOutput = await executeToolCall({
          name: tc.function?.name,
          args: parsedArgs,
          user,
        });
        payloadMessages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(toolOutput),
        });
      }

      turn = await runChatTurn({
        client,
        model,
        payloadMessages,
        temperature,
        tools: rounds < 2 ? tools : undefined,
        onDelta,
      });
    }

    if (!turn.content) {
      const err = new Error('The AI model returned an empty response.');
      err.statusCode = 502;
      throw err;
    }

    if (canUseCache) {
      const cacheKey = getCacheKey({
        model,
        botName,
        category,
        language,
        prompt: lastPrompt,
      });
      writeCache(cacheKey, turn.content);
    }

    return {
      content: turn.content,
      model: turn.resolvedModel,
      responseTimeMs: Date.now() - startedAt,
      cached: false,
    };
  } catch (err) {
    if (err.statusCode) throw err;

    const status = err.status || 502;
    const isQuotaExceeded = err.code === 'insufficient_quota' || /quota/i.test(err.message || '');
    const mapped = new Error(
      status === 401
        ? 'Invalid API key configured on the server.'
        : status === 400 && hasAnyImages
        ? 'The active AI model does not support image inputs. Switch to a vision-capable model (such as Gemini or GPT-4o).'
        : status === 429
        ? isQuotaExceeded
          ? 'AI provider quota exceeded. Check billing/credits or switch to a free-tier provider.'
          : 'AI provider rate limit reached. Please try again in a moment.'
        : 'Unable to reach AI service right now. Please try again.'
    );
    mapped.statusCode = status >= 400 && status < 500 ? status : 502;
    throw mapped;
  }
}

async function translateText({ text, targetLanguage }) {
  const client = getOpenAIClient();
  const completion = await client.chat.completions.create({
    model: env.openaiModel,
    temperature: 0.2,
    messages: [
      {
        role: 'system',
        content: `Translate the user's text cleanly into ${targetLanguage}. Preserve markdown formatting and equations. Output only the translated text.`,
      },
      { role: 'user', content: text },
    ],
  });

  const translated = completion.choices?.[0]?.message?.content?.trim();
  if (!translated) {
    const err = new Error('Translation returned an empty response.');
    err.statusCode = 502;
    throw err;
  }
  return translated;
}

module.exports = {
  CATEGORY_INSTRUCTIONS,
  buildSystemPrompt,
  formatMessageForApi,
  generateReply,
  translateText,
};

const OpenAI = require('openai');
const env = require('../config/env');

const IMAGE_COMMAND_RE = /^\/(?:image|img)\s+(.+)$/i;
const IMAGE_INTENT_RE =
  /^(?:please\s+)?(?:can you\s+)?(?:generate|create|draw|make|paint|render|design)\s+(?:an?\s+|me\s+an?\s+)?(?:image|picture|photo|illustration|artwork|logo|wallpaper|poster|sketch)\s*(?:of|showing|with|for|about)?\s*(.+)$/i;

function extractImagePrompt(text, forceImageMode = false) {
  const trimmed = (text || '').trim();
  if (!trimmed) return null;
  if (forceImageMode) return trimmed;

  const cmdMatch = trimmed.match(IMAGE_COMMAND_RE);
  if (cmdMatch) return cmdMatch[1].trim();

  const intentMatch = trimmed.match(IMAGE_INTENT_RE);
  if (intentMatch && intentMatch[1].trim().length >= 3) {
    return intentMatch[1].trim();
  }

  return null;
}

function resolveImageProvider() {
  if (env.imageProvider && env.imageProvider !== 'auto') {
    return env.imageProvider;
  }
  if (env.hfApiKey) {
    return 'huggingface';
  }
  if (/generativelanguage\.googleapis\.com/i.test(env.openaiBaseUrl || '')) {
    return 'gemini';
  }
  if (env.openaiApiKey && !env.openaiApiKey.startsWith('sk-your-')) {
    return 'openai';
  }
  return 'pollinations';
}

async function generateWithGemini(prompt) {
  if (!env.openaiApiKey) {
    const err = new Error('API key is not configured for image generation.');
    err.statusCode = 503;
    throw err;
  }

  const model = env.imageModel || 'gemini-3.1-flash-image';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(env.openaiApiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMsg = data?.error?.message || '';
    const err = new Error(rawMsg || 'Gemini image generation failed.');
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find((p) => p.inlineData?.data);
  if (!imagePart) {
    const err = new Error('No image was returned by Gemini for that prompt.');
    err.statusCode = 502;
    throw err;
  }

  const mime = imagePart.inlineData.mimeType || 'image/png';
  const textPart = parts.find((p) => p.text)?.text?.trim();

  return {
    imageUrl: `data:${mime};base64,${imagePart.inlineData.data}`,
    caption: textPart || `Generated image for: ${prompt}`,
    model,
  };
}

async function generateWithHuggingFace(prompt) {
  if (!env.hfApiKey) {
    const err = new Error('HF_API_KEY is not configured in backend/.env.');
    err.statusCode = 503;
    throw err;
  }

  const model =
    env.imageModel && env.imageModel.includes('/')
      ? env.imageModel
      : 'stabilityai/stable-diffusion-3-medium-diffusers';

  const res = await fetch(
    `https://router.huggingface.co/hf-inference/models/${model}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.hfApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputs: prompt }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(errText || 'Hugging Face image generation failed.');
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  const contentType = res.headers.get('content-type') || 'image/png';
  const buffer = Buffer.from(await res.arrayBuffer());

  return {
    imageUrl: `data:${contentType};base64,${buffer.toString('base64')}`,
    caption: `Generated image for: ${prompt}`,
    model,
  };
}

async function generateWithOpenAI(prompt) {
  if (!env.openaiApiKey) {
    const err = new Error('OpenAI API key is not configured for image generation.');
    err.statusCode = 503;
    throw err;
  }

  const model = env.imageModel || 'dall-e-3';
  const client = new OpenAI({
    apiKey: env.openaiApiKey,
    ...(env.openaiBaseUrl ? { baseURL: env.openaiBaseUrl } : {}),
    timeout: 45000,
  });

  const result = await client.images.generate({
    model,
    prompt,
    n: 1,
    size: '1024x1024',
    response_format: 'b64_json',
  });

  const b64 = result.data?.[0]?.b64_json;
  if (!b64) {
    const err = new Error('OpenAI did not return an image.');
    err.statusCode = 502;
    throw err;
  }

  return {
    imageUrl: `data:image/png;base64,${b64}`,
    caption: `Generated image for: ${prompt}`,
    model,
  };
}

async function generateWithPollinations(prompt, attempt = 0) {
  const seed = Math.floor(Math.random() * 1_000_000);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
    prompt
  )}?width=768&height=768&nologo=true&seed=${seed}`;

  const headers = env.pollinationsApiKey
    ? { Authorization: `Bearer ${env.pollinationsApiKey}` }
    : {};

  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const rawMessage = errBody?.error?.message || '';
    const retryMatch = rawMessage.match(/Retry after (\d+)s/i);
    const waitSeconds = retryMatch ? Number(retryMatch[1]) : null;

    if (attempt === 0 && waitSeconds && waitSeconds <= 12) {
      await new Promise((resolve) => setTimeout(resolve, (waitSeconds + 1) * 1000));
      return generateWithPollinations(prompt, 1);
    }

    const message = waitSeconds
      ? `Free image generator allows 1 image every 45 seconds. Please wait ${waitSeconds}s and try again.`
      : rawMessage || 'Free image service is temporarily busy. Please try again.';

    const err = new Error(message);
    err.statusCode = res.status === 402 || res.status === 429 ? 429 : 502;
    throw err;
  }

  const contentType = res.headers.get('content-type') || 'image/jpeg';
  if (!contentType.startsWith('image/')) {
    const err = new Error('Image service returned an unexpected response.');
    err.statusCode = 502;
    throw err;
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  return {
    imageUrl: `data:${contentType};base64,${buffer.toString('base64')}`,
    caption: `Generated image for: ${prompt}`,
    model: 'pollinations',
  };
}

async function runProvider(provider, prompt) {
  if (provider === 'huggingface') return generateWithHuggingFace(prompt);
  if (provider === 'gemini') return generateWithGemini(prompt);
  if (provider === 'pollinations') return generateWithPollinations(prompt);
  return generateWithOpenAI(prompt);
}

async function generateImage({ prompt }) {
  const startedAt = Date.now();
  const provider = resolveImageProvider();

  let generated;
  try {
    generated = await runProvider(provider, prompt);
  } catch (err) {
    const canFallback =
      env.imageProvider === 'auto' &&
      provider !== 'pollinations' &&
      [402, 404, 410, 429].includes(err.statusCode);

    if (!canFallback) {
      throw err;
    }
    generated = await generateWithPollinations(prompt);
  }

  return {
    ...generated,
    responseTimeMs: Date.now() - startedAt,
  };
}

module.exports = {
  extractImagePrompt,
  resolveImageProvider,
  generateImage,
};

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const createApp = require('../app');
const { parseCookieHeader, signAuthToken } = require('../middleware/auth');
const { buildSystemPrompt, formatMessageForApi } = require('../services/aiService');
const { deriveTitle, sanitizeImages } = require('../services/chatService');
const { extractImagePrompt } = require('../services/imageService');
const { buildGoogleCalendarUrl, buildIcsContent } = require('../services/integrationService');
const { chunkText, scoreChunk, tokenize } = require('../services/ragService');

test('parseCookieHeader parses cookies safely', () => {
  const cookies = parseCookieHeader('foo=bar; token=abc.def.ghi; empty=');
  assert.equal(cookies.foo, 'bar');
  assert.equal(cookies.token, 'abc.def.ghi');
  assert.equal(cookies.empty, '');
});

test('signAuthToken produces a three-part JWT', () => {
  const token = signAuthToken({ _id: '507f1f77bcf86cd799439011', role: 'user' });
  assert.equal(token.split('.').length, 3);
});

test('deriveTitle collapses whitespace and truncates long prompts', () => {
  assert.equal(deriveTitle('  Hello   world  '), 'Hello world');
  const longText = 'a'.repeat(70);
  const title = deriveTitle(longText);
  assert.ok(title.length <= 48);
  assert.ok(title.endsWith('...'));
});

test('buildSystemPrompt applies botName, category tone, customInstructions, and contextChunks', () => {
  const prompt = buildSystemPrompt({
    botName: 'Atlas',
    category: 'professional',
    customInstructions: 'Always use bullet points.',
    contextChunks: [{ fileName: 'notes.md', chunkIndex: 0, content: 'Ohm law V = I * R' }],
  });
  assert.match(prompt, /Atlas/);
  assert.match(prompt, /executive-ready/);
  assert.match(prompt, /Always use bullet points\./);
  assert.match(prompt, /notes\.md #1/);
});

test('chunkText splits long text cleanly and scoreChunk ranks relevant chunks higher', () => {
  const longText = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} about circuits.`).join(' ');
  const chunks = chunkText(longText, 300, 50);
  assert.ok(chunks.length > 1);

  const qTokens = tokenize('voltage resistance ohm law');
  const high = scoreChunk(qTokens, 'Ohm law relates voltage, current, and resistance.');
  const low = scoreChunk(qTokens, 'Baking sourdough bread requires flour and water.');
  assert.ok(high > low);
});

test('sanitizeImages validates data URLs and formatMessageForApi builds multimodal parts', () => {
  const validImg = 'data:image/png;base64,iVBORw0KGgo=';
  assert.deepEqual(sanitizeImages([validImg]), [validImg]);
  assert.throws(() => sanitizeImages(['https://example.com/a.png']), /Only PNG/);

  const formatted = formatMessageForApi({
    role: 'user',
    content: 'Solve this',
    images: [validImg],
  });
  assert.equal(formatted.role, 'user');
  assert.equal(formatted.content[0].type, 'text');
  assert.equal(formatted.content[1].type, 'image_url');
});

test('extractImagePrompt detects slash commands, natural image prompts, and image mode', () => {
  assert.equal(extractImagePrompt('/image sunset over ocean'), 'sunset over ocean');
  assert.equal(extractImagePrompt('generate an image of a futuristic city'), 'a futuristic city');
  assert.equal(extractImagePrompt('explain ohms law'), null);
  assert.equal(extractImagePrompt('a calm mountain lake', true), 'a calm mountain lake');
});

test('buildGoogleCalendarUrl and buildIcsContent generate valid calendar entries', () => {
  const start = new Date('2026-12-10T10:00:00Z');
  const end = new Date('2026-12-10T11:00:00Z');
  const url = buildGoogleCalendarUrl({
    title: 'Study Session',
    startTime: start,
    endTime: end,
    description: 'Physics review',
  });
  assert.match(url, /calendar\.google\.com\/calendar\/render/);
  assert.match(url, /Study\+Session/);

  const ics = buildIcsContent({
    _id: 'evt123',
    title: 'Study Session',
    description: 'Physics review',
    startTime: start,
    endTime: end,
  });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /SUMMARY:Study Session/);
});

test('GET /api/health returns 200 ok', async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

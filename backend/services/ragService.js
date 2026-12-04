const crypto = require('crypto');
const pdfParse = require('pdf-parse');
const DocumentChunk = require('../models/DocumentChunk');

const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 150;
const MAX_CHUNKS_PER_DOC = 150;
const STOPWORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in',
  'for', 'with', 'as', 'by', 'from', 'that', 'this', 'it', 'be', 'are', 'was',
  'were', 'what', 'when', 'where', 'who', 'why', 'how', 'can', 'could', 'would',
  'should', 'do', 'does', 'did', 'have', 'has', 'had', 'my', 'your', 'me', 'about',
]);

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function chunkText(text, chunkSize = CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  const cleaned = (text || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!cleaned) return [];

  const chunks = [];
  let start = 0;

  while (start < cleaned.length && chunks.length < MAX_CHUNKS_PER_DOC) {
    let end = Math.min(start + chunkSize, cleaned.length);
    if (end < cleaned.length) {
      const breakPoint = cleaned.lastIndexOf('\n', end);
      const spacePoint = cleaned.lastIndexOf(' ', end);
      const candidate = breakPoint > start + chunkSize * 0.5 ? breakPoint : spacePoint;
      if (candidate > start + chunkSize * 0.4) {
        end = candidate;
      }
    }

    const slice = cleaned.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= cleaned.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

async function extractTextFromFile(file) {
  const lowerName = (file.originalname || '').toLowerCase();
  if (lowerName.endsWith('.pdf')) {
    const parsed = await pdfParse(file.buffer);
    return parsed.text || '';
  }
  return file.buffer.toString('utf8');
}

function scoreChunk(queryTokens, chunkContent) {
  if (queryTokens.length === 0) return 0;
  const chunkTokens = tokenize(chunkContent);
  if (chunkTokens.length === 0) return 0;

  const freq = new Map();
  for (const tok of chunkTokens) {
    freq.set(tok, (freq.get(tok) || 0) + 1);
  }

  let score = 0;
  const uniqueQuery = new Set(queryTokens);
  for (const qt of uniqueQuery) {
    const exact = freq.get(qt) || 0;
    if (exact > 0) {
      score += 2 + Math.min(exact, 4) * 0.5;
      continue;
    }
    // Partial prefix match helps catch singular/plural variants
    if (qt.length >= 4) {
      for (const ct of freq.keys()) {
        if (ct.startsWith(qt) || qt.startsWith(ct)) {
          score += 1;
          break;
        }
      }
    }
  }

  return score;
}

async function indexDocument({ userId, file }) {
  const rawText = await extractTextFromFile(file);
  const chunks = chunkText(rawText);
  if (chunks.length === 0) {
    const err = new Error('Could not extract readable text from this file.');
    err.statusCode = 400;
    throw err;
  }

  const documentId = crypto.randomUUID();
  const docs = chunks.map((content, idx) => ({
    userId,
    documentId,
    fileName: file.originalname,
    chunkIndex: idx,
    content,
  }));

  await DocumentChunk.insertMany(docs);

  return {
    documentId,
    fileName: file.originalname,
    chunkCount: docs.length,
  };
}

async function retrieveRelevantContext({ userId, query, limit = 4 }) {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  const chunks = await DocumentChunk.find({ userId })
    .select('fileName chunkIndex content')
    .lean();

  if (chunks.length === 0) return [];

  const scored = chunks
    .map((chunk) => ({
      fileName: chunk.fileName,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      score: scoreChunk(queryTokens, chunk.content),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}

module.exports = {
  tokenize,
  chunkText,
  scoreChunk,
  indexDocument,
  retrieveRelevantContext,
};

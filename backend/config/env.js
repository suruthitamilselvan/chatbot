const dotenv = require('dotenv');

dotenv.config();

const parseList = (value) =>
  (value || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

const parseOrigins = (value) =>
  (value || 'http://localhost:3000')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const clientOrigins = parseOrigins(process.env.CLIENT_URL);

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: clientOrigins[0] || 'http://localhost:3000',
  clientOrigins,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/chatbot_app',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  openaiBaseUrl: process.env.OPENAI_BASE_URL || '',
  imageProvider: (process.env.IMAGE_PROVIDER || 'auto').toLowerCase(),
  imageModel: process.env.IMAGE_MODEL || '',
  hfApiKey: process.env.HF_API_KEY || '',
  pollinationsApiKey: process.env.POLLINATIONS_API_KEY || '',
  adminEmails: parseList(process.env.ADMIN_EMAILS),
};

module.exports = env;

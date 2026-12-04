const bcrypt = require('bcryptjs');
const env = require('../config/env');
const User = require('../models/User');
const { getAuthCookieOptions, signAuthToken } = require('../middleware/auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_THEMES = new Set(['light', 'dark']);
const VALID_CATEGORIES = new Set(['general', 'casual', 'professional', 'creative']);

async function register(req, res, next) {
  try {
    const name = (req.body.name || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';

    if (name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const totalUsers = await User.estimatedDocumentCount();
    const isAdmin = totalUsers === 0 || env.adminEmails.includes(email);

    const user = await User.create({
      name,
      email,
      passwordHash,
      role: isAdmin ? 'admin' : 'user',
    });

    const token = signAuthToken(user);
    res.cookie('token', token, getAuthCookieOptions());
    return res.status(201).json({ user: user.toSafeObject(), token });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';

    if (!EMAIL_RE.test(email) || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    user.lastActiveAt = new Date();
    await user.save();

    const token = signAuthToken(user);
    res.cookie('token', token, getAuthCookieOptions());
    return res.json({ user: user.toSafeObject(), token });
  } catch (err) {
    return next(err);
  }
}

function logout(req, res) {
  const options = getAuthCookieOptions();
  res.clearCookie('token', {
    httpOnly: options.httpOnly,
    sameSite: options.sameSite,
    secure: options.secure,
    path: options.path,
  });
  return res.json({ ok: true });
}

function me(req, res) {
  return res.json({ user: req.user.toSafeObject() });
}

async function updatePreferences(req, res, next) {
  try {
    const {
      botName,
      theme,
      defaultCategory,
      customInstructions,
      language,
      autoSpeak,
      webhookUrl,
    } = req.body;
    const updates = {};

    if (typeof botName === 'string') {
      const cleaned = botName.trim();
      if (!cleaned || cleaned.length > 40) {
        return res.status(400).json({ error: 'Chatbot name must be between 1 and 40 characters.' });
      }
      updates['preferences.botName'] = cleaned;
    }

    if (theme !== undefined) {
      if (!VALID_THEMES.has(theme)) {
        return res.status(400).json({ error: 'Theme must be light or dark.' });
      }
      updates['preferences.theme'] = theme;
    }

    if (defaultCategory !== undefined) {
      if (!VALID_CATEGORIES.has(defaultCategory)) {
        return res.status(400).json({ error: 'Invalid default category.' });
      }
      updates['preferences.defaultCategory'] = defaultCategory;
    }

    if (customInstructions !== undefined) {
      if (typeof customInstructions !== 'string' || customInstructions.trim().length > 1000) {
        return res.status(400).json({ error: 'Custom instructions must be 1,000 characters or fewer.' });
      }
      updates['preferences.customInstructions'] = customInstructions.trim();
    }

    if (language !== undefined) {
      if (typeof language !== 'string' || !language.trim() || language.trim().length > 30) {
        return res.status(400).json({ error: 'Invalid language selection.' });
      }
      updates['preferences.language'] = language.trim();
    }

    if (autoSpeak !== undefined) {
      if (typeof autoSpeak !== 'boolean') {
        return res.status(400).json({ error: 'autoSpeak must be a boolean.' });
      }
      updates['preferences.autoSpeak'] = autoSpeak;
    }

    if (webhookUrl !== undefined) {
      const cleanedUrl = typeof webhookUrl === 'string' ? webhookUrl.trim() : '';
      if (cleanedUrl && !/^https?:\/\/.+/i.test(cleanedUrl)) {
        return res.status(400).json({ error: 'Webhook URL must start with http:// or https://.' });
      }
      updates['preferences.webhookUrl'] = cleanedUrl;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid preference fields provided.' });
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    return res.json({ user: updated.toSafeObject() });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  me,
  updatePreferences,
};

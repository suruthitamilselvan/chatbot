const express = require('express');
const {
  register,
  login,
  logout,
  me,
  updatePreferences,
} = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.patch('/preferences', requireAuth, updatePreferences);

module.exports = router;

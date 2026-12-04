const express = require('express');
const { getAnalytics } = require('../controllers/adminController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/analytics', requireAuth, requireAdmin, getAnalytics);

module.exports = router;

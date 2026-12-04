const express = require('express');
const {
  listEvents,
  deleteEvent,
  downloadIcs,
} = require('../controllers/integrationController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.get('/events', listEvents);
router.delete('/events/:id', deleteEvent);
router.get('/events/:id/ics', downloadIcs);

module.exports = router;

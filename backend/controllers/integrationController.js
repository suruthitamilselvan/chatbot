const CalendarEvent = require('../models/CalendarEvent');
const { buildIcsContent } = require('../services/integrationService');

async function listEvents(req, res, next) {
  try {
    const events = await CalendarEvent.find({ userId: req.user._id })
      .sort({ startTime: 1 })
      .limit(30)
      .lean();

    return res.json({ events });
  } catch (err) {
    return next(err);
  }
}

async function deleteEvent(req, res, next) {
  try {
    const deleted = await CalendarEvent.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

async function downloadIcs(req, res, next) {
  try {
    const event = await CalendarEvent.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!event) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const ics = buildIcsContent(event);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="event-${event._id}.ics"`);
    return res.send(ics);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEvents,
  deleteEvent,
  downloadIcs,
};

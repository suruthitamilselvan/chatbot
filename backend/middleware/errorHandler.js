function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, _next) {
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource identifier.' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: 'An account with that email already exists.' });
  }

  const status = err.statusCode || 500;
  const message =
    status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err.message || 'Internal server error.';

  if (status >= 500) {
    console.error('[server error]', err);
  }
  return res.status(status).json({ error: message });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};

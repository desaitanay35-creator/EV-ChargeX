const crypto = require('crypto');
const config = require('../config');

function internalAuth(req, res, next) {
  const apiKey = req.headers['x-internal-api-key'];

  if (!apiKey) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Missing internal API key' });
  }

  const expectedKey = config.internalApiKey;
  if (!expectedKey) {
    return res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Internal API key not configured' });
  }

  const keyBuffer = Buffer.from(String(apiKey));
  const expectedBuffer = Buffer.from(String(expectedKey));

  if (keyBuffer.length !== expectedBuffer.length) {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Invalid internal API key' });
  }

  if (!crypto.timingSafeEqual(keyBuffer, expectedBuffer)) {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Invalid internal API key' });
  }

  next();
}

module.exports = internalAuth;

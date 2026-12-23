require('dotenv').config();

const mailSecureStr = String(process.env.MAIL_SECURE || '').toLowerCase();
const mailPortInt = parseInt(process.env.MAIL_PORT || '465', 10);
const isSecure = mailSecureStr === 'true' || mailPortInt === 465;

const rawPassword = process.env.MAIL_PASSWORD || '';
// Trim spaces safely (Google App Passwords are 16 chars without spaces)
const cleanPassword = rawPassword.replace(/\s+/g, '');

module.exports = {
  port: parseInt(process.env.MAIL_SERVICE_PORT || '8025', 10),
  host: process.env.HOST || '127.0.0.1',
  internalApiKey: process.env.MAIL_INTERNAL_API_KEY || 'dev-internal-secret-key-evchargex-2026',
  smtp: {
    host: process.env.MAIL_HOST || 'smtp.gmail.com',
    port: mailPortInt,
    secure: isSecure,
    user: (process.env.MAIL_USER || '').trim(),
    password: cleanPassword,
    fromName: process.env.MAIL_FROM_NAME || 'EV-Chargex',
    fromAddress: (process.env.MAIL_FROM_ADDRESS || '').trim() || (process.env.MAIL_USER || '').trim() || 'support@evchargex.com',
    replyTo: (process.env.MAIL_REPLY_TO || '').trim() || (process.env.MAIL_USER || '').trim() || 'support@evchargex.com',
  },
  supportEmail: process.env.EVCHARGEX_SUPPORT_EMAIL || 'support@evchargex.com',
  supportPhone: process.env.EVCHARGEX_SUPPORT_PHONE || '+91 1800-123-4567',
  website: process.env.EVCHARGEX_WEBSITE || 'https://www.evchargex.com',
};

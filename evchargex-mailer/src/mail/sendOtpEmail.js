const { getTransporter } = require('./transporter');
const config = require('../config');

function mapSmtpError(err) {
  if (!err) return { code: 'SMTP_UNKNOWN_ERROR', message: 'Unknown SMTP error' };

  const errMsg = err.message || '';
  const errCode = err.code || '';
  const responseCode = err.responseCode || 0;

  if (errCode === 'EAUTH' || responseCode === 535 || errMsg.includes('535') || errMsg.includes('BadCredentials')) {
    return { code: 'SMTP_AUTH_FAILED', message: 'SMTP authentication failed. Check your Gmail App Password.' };
  }
  if (errCode === 'ECONNREFUSED' || errCode === 'ECONNRESET' || errCode === 'ESOCKET') {
    return { code: 'SMTP_CONNECTION_FAILED', message: 'Failed to connect to SMTP server host/port.' };
  }
  if (errCode === 'ETIMEDOUT') {
    return { code: 'SMTP_TIMEOUT', message: 'SMTP connection timed out.' };
  }
  if (errCode === 'EENVELOPE' || responseCode === 550 || responseCode === 553) {
    return { code: 'SMTP_RECIPIENT_REJECTED', message: 'Recipient email address was rejected by SMTP server.' };
  }
  return { code: 'SMTP_DELIVERY_FAILED', message: errMsg || 'Failed to deliver email' };
}

async function sendOtpEmail(data) {
  const { to, user_name, otp, amount, payment_id, session_id, payment_method, expires_minutes = 5 } = data;

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f7f6; margin: 0; padding: 20px; color: #1a202c; }
    .container { max-width: 550px; background: #ffffff; border-radius: 12px; margin: 0 auto; padding: 32px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px rgba(0,0,0,0.05); }
    .header { text-align: center; border-bottom: 2px solid #10b981; padding-bottom: 16px; margin-bottom: 24px; }
    .logo-text { font-size: 26px; font-weight: 800; color: #064e3b; letter-spacing: -0.5px; }
    .logo-sub { color: #10b981; font-weight: 600; }
    .title { font-size: 20px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
    .otp-box { background: #ecfdf5; border: 2px dashed #10b981; border-radius: 10px; text-align: center; padding: 20px; margin: 24px 0; }
    .otp-code { font-size: 38px; font-weight: 800; letter-spacing: 8px; color: #047857; font-family: monospace; }
    .details { background: #f8fafc; border-radius: 8px; padding: 16px; margin: 20px 0; font-size: 14px; }
    .details-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
    .details-row:last-child { border-bottom: none; }
    .label { color: #64748b; font-weight: 500; }
    .value { color: #0f172a; font-weight: 700; }
    .warning { color: #dc2626; font-size: 13px; font-weight: 600; text-align: center; margin-top: 16px; }
    .footer { text-align: center; margin-top: 28px; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 16px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-text">EV-CHARGE<span class="logo-sub">X</span></div>
    </div>
    <div class="title">Payment Verification Code</div>
    <p>Hello <strong>${user_name}</strong>,</p>
    <p>Use the verification code below to authorize your EV-Chargex charging session payment:</p>

    <div class="otp-box">
      <div class="otp-code">${otp}</div>
    </div>

    <div class="details">
      <div class="details-row"><span class="label">Amount Due:</span><span class="value">₹${amount}</span></div>
      <div class="details-row"><span class="label">Payment ID:</span><span class="value">#${payment_id}</span></div>
      <div class="details-row"><span class="label">Charging Session:</span><span class="value">#${session_id || 'N/A'}</span></div>
      <div class="details-row"><span class="label">Payment Method:</span><span class="value">${payment_method}</span></div>
      <div class="details-row"><span class="label">Validity:</span><span class="value">${expires_minutes} minutes</span></div>
    </div>

    <p class="warning">⚠️ Security Warning: Do not share this code with anyone. EV-Chargex staff will never ask for your verification code.</p>

    <div class="footer">
      This is an automated operational message from EV-Chargex Platform.<br>
      Need help? Contact support at ${config.supportEmail} or ${config.supportPhone}.
    </div>
  </div>
</body>
</html>
  `;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[SIMULATED EMAIL] To: ${to} | OTP: [REDACTED] | Payment #${payment_id}`);
    return { success: true, messageId: `simulated-${Date.now()}` };
  }

  const mailOptions = {
    from: `"${config.smtp.fromName}" <${config.smtp.fromAddress}>`,
    to,
    replyTo: config.smtp.replyTo,
    subject: `EV-Chargex Payment Verification Code`,
    html: htmlContent,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    if (info.rejected && info.rejected.length > 0 && (!info.accepted || info.accepted.length === 0)) {
      throw { code: 'EENVELOPE', message: 'All recipients rejected by SMTP server', responseCode: 550 };
    }
    return { success: true, messageId: info.messageId, accepted: info.accepted, rejected: info.rejected };
  } catch (err) {
    const safeErr = mapSmtpError(err);
    throw safeErr;
  }
}

module.exports = { sendOtpEmail, mapSmtpError };

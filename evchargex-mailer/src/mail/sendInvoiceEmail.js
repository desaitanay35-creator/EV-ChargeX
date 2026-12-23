const { getTransporter } = require('./transporter');
const config = require('../config');

async function sendInvoiceEmail(data) {
  const { to, user_name, invoice_number, pdf_base64, pdf_buffer, amount, station_name } = data;

  let attachmentBuffer = null;
  if (pdf_buffer && Buffer.isBuffer(pdf_buffer)) {
    attachmentBuffer = pdf_buffer;
  } else if (pdf_base64) {
    attachmentBuffer = Buffer.from(pdf_base64, 'base64');
  }

  if (!attachmentBuffer) {
    throw new Error('Missing attachment PDF Buffer or base64');
  }

  const safeFilename = `EV-Chargex_Invoice_${invoice_number || 'receipt'}.pdf`;

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f7f6; margin: 0; padding: 20px; color: #1a202c; }
    .container { max-width: 580px; background: #ffffff; border-radius: 12px; margin: 0 auto; padding: 32px; border: 1px solid #e2e8f0; }
    .header { text-align: center; border-bottom: 2px solid #10b981; padding-bottom: 16px; margin-bottom: 24px; }
    .logo-text { font-size: 26px; font-weight: 800; color: #064e3b; }
    .logo-sub { color: #10b981; }
    .title { font-size: 20px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
    .card { background: #f0fdf4; border: 1px solid #a7f3d0; border-radius: 8px; padding: 20px; margin: 20px 0; }
    .amount { font-size: 28px; font-weight: 800; color: #047857; }
    .footer { text-align: center; margin-top: 28px; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 16px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-text">EV-CHARGE<span class="logo-sub">X</span></div>
    </div>
    <div class="title">Payment Receipt & Invoice</div>
    <p>Hello <strong>${user_name || 'Customer'}</strong>,</p>
    <p>Thank you for charging with EV-Chargex. Your payment has been successfully completed!</p>

    <div class="card">
      <div>Amount Paid: <span class="amount">₹${amount || '0.00'}</span></div>
      <div style="margin-top: 8px; font-weight: 600; color: #334155;">Invoice Number: ${invoice_number}</div>
      ${station_name ? `<div style="color: #64748b; font-size: 13px;">Station: ${station_name}</div>` : ''}
    </div>

    <p>📎 Your official PDF charging invoice (<strong>${safeFilename}</strong>) is attached to this email.</p>

    <div class="footer">
      This is a computer-generated receipt from EV-Chargex Platform.<br>
      Questions? Reach out to ${config.supportEmail} or ${config.supportPhone}.<br>
      <em>Simulated payment environment notice: No real money was charged.</em>
    </div>
  </div>
</body>
</html>
  `;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[SIMULATED INVOICE EMAIL] To: ${to} | Invoice: ${invoice_number} | Amount: ₹${amount}`);
    return { success: true, messageId: `simulated-invoice-${Date.now()}` };
  }

  const mailOptions = {
    from: `"${config.smtp.fromName}" <${config.smtp.fromAddress}>`,
    to,
    replyTo: config.smtp.replyTo,
    subject: `EV-Chargex Payment Receipt — ${invoice_number}`,
    html: htmlContent,
    attachments: [
      {
        filename: safeFilename,
        content: attachmentBuffer,
        contentType: 'application/pdf',
      },
    ],
  };

  const info = await transporter.sendMail(mailOptions);
  return { success: true, messageId: info.messageId };
}

module.exports = sendInvoiceEmail;

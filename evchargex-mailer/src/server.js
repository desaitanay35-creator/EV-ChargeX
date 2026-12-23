const express = require('express');
const helmet = require('helmet');
const config = require('./config');
const internalAuth = require('./middleware/internalAuth');
const { isSmtpReady } = require('./mail/transporter');
const { sendOtpEmail } = require('./mail/sendOtpEmail');
const sendInvoiceEmail = require('./mail/sendInvoiceEmail');
const { generateInvoicePdf } = require('./invoice/generateInvoicePdf');
const {
  validateOtpPayload,
  validateInvoicePayload,
  validateInvoiceMailPayload,
} = require('./utils/validation');

const app = express();

app.use(helmet());
app.use(express.json({ limit: '10mb' }));

// Health Check Endpoint (Public for internal status checks)
app.get('/health', (req, res) => {
  const smtpReady = isSmtpReady();
  res.json({
    status: smtpReady ? 'ok' : 'degraded',
    service: 'evchargex-mailer',
    smtp_ready: smtpReady,
    pdf_ready: true,
  });
});

// 1. Internal Payment OTP Email Endpoint
app.post('/internal/mail/payment-otp', internalAuth, async (req, res) => {
  try {
    const error = validateOtpPayload(req.body);
    if (error) {
      return res.status(400).json({ error: 'INVALID_PAYLOAD', message: error });
    }

    const result = await sendOtpEmail(req.body);
    return res.json({
      success: true,
      message: 'OTP email sent successfully',
      message_id: result.messageId,
      accepted: result.accepted || [],
      rejected: result.rejected || [],
    });
  } catch (err) {
    const errCode = err.code || 'MAIL_DELIVERY_FAILED';
    const errMsg = err.message || 'Failed to send OTP email';
    console.error(`[MAIL ERROR] Code: ${errCode} | Message: ${errMsg}`);
    return res.status(502).json({
      error: errCode,
      message: errMsg,
    });
  }
});

// 2. Internal Invoice PDF Generation Endpoint
app.post('/internal/pdf/invoice', internalAuth, async (req, res) => {
  try {
    const error = validateInvoicePayload(req.body);
    if (error) {
      return res.status(400).json({ error: 'INVALID_PAYLOAD', message: error });
    }

    const pdfBuffer = await generateInvoicePdf(req.body);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice_${req.body.invoice.invoice_number}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Error generating PDF invoice:', err);
    return res.status(500).json({
      error: 'PDF_GENERATION_FAILED',
      message: err.message || 'Failed to generate PDF invoice',
    });
  }
});

// 3. Internal Payment Invoice Email Endpoint
app.post('/internal/mail/payment-invoice', internalAuth, async (req, res) => {
  try {
    const error = validateInvoiceMailPayload(req.body);
    if (error) {
      return res.status(400).json({ error: 'INVALID_PAYLOAD', message: error });
    }

    const result = await sendInvoiceEmail(req.body);
    return res.json({
      success: true,
      message: 'Invoice email sent successfully',
      message_id: result.messageId,
    });
  } catch (err) {
    console.error('Error sending invoice email:', err);
    return res.status(502).json({
      error: 'INVOICE_MAIL_DELIVERY_FAILED',
      message: err.message || 'Failed to send invoice email',
    });
  }
});

if (require.main === module) {
  app.listen(config.port, config.host, () => {
    console.log(`evchargex-mailer service running at http://${config.host}:${config.port}`);
  });
}

module.exports = app;

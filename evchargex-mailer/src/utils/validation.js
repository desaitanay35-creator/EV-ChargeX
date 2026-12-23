function validateEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email.trim());
}

function validateOtpPayload(body) {
  if (!body) return 'Payload is missing';
  if (!validateEmail(body.to)) return 'Invalid or missing "to" email address';
  if (!body.user_name) return 'Missing user_name';
  if (!body.otp || String(body.otp).length !== 4) return 'OTP must be a 4-digit string';
  if (!body.amount) return 'Missing amount';
  if (!body.payment_id) return 'Missing payment_id';
  if (!body.payment_method) return 'Missing payment_method';
  return null; // Valid
}

function validateInvoicePayload(body) {
  if (!body) return 'Payload is missing';
  if (body.schema_version && !String(body.schema_version).startsWith('1.')) {
    return `Unsupported schema_version: ${body.schema_version}`;
  }
  if (!body.invoice || !body.invoice.invoice_number) return 'Missing invoice.invoice_number';
  const customerObj = body.customer || body.user;
  if (!customerObj || !customerObj.email) return 'Missing customer.email';
  if (!validateEmail(customerObj.email)) return 'Invalid customer.email';
  if (!body.cost || body.cost.total === undefined) return 'Missing cost.total';
  return null; // Valid
}

function validateInvoiceMailPayload(body) {
  if (!body) return 'Payload is missing';
  if (!validateEmail(body.to)) return 'Invalid or missing "to" email address';
  if (!body.invoice_number) return 'Missing invoice_number';
  if (!body.pdf_base64 && !body.pdf_buffer) return 'Missing pdf_base64 attachment';
  return null; // Valid
}

module.exports = {
  validateEmail,
  validateOtpPayload,
  validateInvoicePayload,
  validateInvoiceMailPayload,
};

const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const app = require('../src/server');

let server;
let port;
const validKey = 'dev-internal-secret-key-evchargex-2026';

function makeRequest(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = [];
      res.on('data', (chunk) => data.push(chunk));
      res.on('end', () => {
        const bodyBuffer = Buffer.concat(data);
        let json = null;
        if (res.headers['content-type'] && res.headers['content-type'].includes('application/json')) {
          try {
            json = JSON.parse(bodyBuffer.toString());
          } catch (e) {}
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          bodyBuffer,
          json,
        });
      });
    });

    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

test.before((t, done) => {
  server = app.listen(0, '127.0.0.1', () => {
    port = server.address().port;
    done();
  });
});

test.after((t, done) => {
  server.close(done);
});

test('1. GET /health returns 200 and readiness status', async () => {
  const res = await makeRequest({
    host: '127.0.0.1',
    port,
    path: '/health',
    method: 'GET',
  });
  assert.strictEqual(res.statusCode, 200);
  assert.ok(res.json.status === 'ok' || res.json.status === 'degraded');
  assert.strictEqual(res.json.service, 'evchargex-mailer');
});

test('2. Missing X-Internal-API-Key returns 401', async () => {
  const res = await makeRequest({
    host: '127.0.0.1',
    port,
    path: '/internal/mail/payment-otp',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  }, { to: 'test@example.com' });
  assert.strictEqual(res.statusCode, 401);
});

test('3. Unequal length or invalid X-Internal-API-Key returns 403 timing-safely', async () => {
  const res = await makeRequest({
    host: '127.0.0.1',
    port,
    path: '/internal/mail/payment-otp',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-API-Key': 'short-key',
    },
  }, { to: 'test@example.com' });
  assert.strictEqual(res.statusCode, 403);
});

test('4. POST /internal/mail/payment-otp with valid payload succeeds', async () => {
  const res = await makeRequest({
    host: '127.0.0.1',
    port,
    path: '/internal/mail/payment-otp',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-API-Key': validKey,
    },
  }, {
    to: 'tanay@example.com',
    user_name: 'Tanay Desai',
    otp: '4821',
    amount: '224.74',
    payment_id: 10443,
    session_id: 14447,
    payment_method: 'UPI',
  });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.success, true);
});

test('5. POST /internal/pdf/invoice generates A4 PDF buffer with application/pdf header', async () => {
  const res = await makeRequest({
    host: '127.0.0.1',
    port,
    path: '/internal/pdf/invoice',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-API-Key': validKey,
    },
  }, {
    schema_version: '1.0',
    invoice: {
      invoice_number: 'INV-ECX-2026-0010443',
      amount: '224.74',
      payment_method: 'UPI',
      transaction_id: 'TXN-1234567890',
      created_at: '05 Aug 2026',
    },
    user: {
      username: 'tanay',
      email: 'tanay@example.com',
      full_name: 'Tanay Desai',
    },
    booking: {
      type: 'Charging-only',
      trip_id: null,
    },
    cost: {
      energy_charge: '224.74',
      subtotal: '224.74',
      total: '224.74',
    },
  });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.headers['content-type'], 'application/pdf');
  assert.ok(res.bodyBuffer.length > 500);
});

test('6. Unsupported schema_version in PDF invoice returns 400', async () => {
  const res = await makeRequest({
    host: '127.0.0.1',
    port,
    path: '/internal/pdf/invoice',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-API-Key': validKey,
    },
  }, {
    schema_version: '2.0',
    invoice: { invoice_number: 'INV-1' },
    user: { email: 'a@b.com' },
    cost: { total: '10' },
  });
  assert.strictEqual(res.statusCode, 400);
});

test('7. POST /internal/mail/payment-invoice sends PDF attachment successfully', async () => {
  const pdfDummyBase64 = Buffer.from('%PDF-1.4 dummy pdf content').toString('base64');
  const res = await makeRequest({
    host: '127.0.0.1',
    port,
    path: '/internal/mail/payment-invoice',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-API-Key': validKey,
    },
  }, {
    to: 'tanay@example.com',
    user_name: 'Tanay Desai',
    invoice_number: 'INV-ECX-2026-0010443',
    pdf_base64: pdfDummyBase64,
    amount: '224.74',
    station_name: 'Jio-bp Pulse',
  });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.json.success, true);
});

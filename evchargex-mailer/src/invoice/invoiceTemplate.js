const fs = require('fs');
const path = require('path');
const config = require('../config');

const cssContent = fs.readFileSync(path.join(__dirname, 'invoice.css'), 'utf8');

function renderInvoiceHtml(data) {
  const invoice = data.invoice || {};
  const customer = data.customer || data.user || {};
  const vehicle = data.vehicle || {};
  const session = data.charging_session || data.session || {};
  const station = data.station || {};
  const charger = data.charger || {};
  const operator = data.operator || {};
  const cost = data.cost || {};
  const support = data.support || {};

  const customerName = customer.full_name || customer.username || 'Valued Customer';
  const customerId = customer.id ? `U-${customer.id}` : 'N/A';
  const customerEmail = customer.email || 'N/A';
  const customerPhone = customer.phone || 'Not provided';
  const customerCityState = [customer.city, customer.state].filter(Boolean).join(' ') || 'N/A';

  const sessionDuration = session.duration_minutes !== undefined ? `${session.duration_minutes} minutes` : 'N/A';
  const energyDelivered = session.energy_kwh || session.energy_consumed_kwh || '0.00';
  const tariffRate = cost.tariff_per_kwh || charger.price_per_kwh || '0.00';
  const energyCharge = cost.energy_charge || cost.subtotal || invoice.amount || '0.00';
  const totalAmount = cost.total || invoice.amount || '0.00';

  const stationHandledBy = operator.handled_by || station.operator_name || 'TATA Power Operator Desk';
  const operatorName = operator.full_name || 'Not assigned';
  const operatorId = operator.id ? `OP-${operator.id}` : 'N/A';
  const operatorContact = operator.phone || 'Not available';
  const operatorEmail = operator.email || 'Not available';

  const supportName = support.central_support_name || config.supportName || 'EV-Chargex Support Team';
  const supportPhone = support.central_support_phone || config.supportPhone;
  const supportEmail = support.central_support_email || config.supportEmail;
  const supportWebsite = support.website || config.website;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>EV-Chargex Invoice ${invoice.invoice_number || ''}</title>
  <style>
    ${cssContent}
  </style>
</head>
<body>
  <div class="invoice-container">
    <!-- Top Header -->
    <div class="header">
      <div class="brand-wrapper">
        <svg class="logo-icon" viewBox="0 0 100 100" fill="none">
          <circle cx="50" cy="50" r="45" fill="#10b981"/>
          <path d="M45 20L25 55H48L40 80L70 42H48L55 20Z" fill="#ffffff"/>
          <path d="M75 30C75 30 82 25 85 35C88 45 78 50 78 50" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
        </svg>
        <div>
          <div class="brand-title">EV-Charge<span>x</span></div>
          <div class="brand-sub">Charging Bill / Invoice</div>
        </div>
      </div>

      <div class="header-illustration">
        <svg viewBox="0 0 200 70" fill="none">
          <rect x="150" y="10" width="35" height="50" rx="4" fill="#047857"/>
          <rect x="155" y="18" width="25" height="20" rx="2" fill="#ffffff"/>
          <path d="M165 24L160 32H166L164 36L172 28H166L168 24Z" fill="#10b981"/>
          <path d="M150 40H135V50H125" stroke="#047857" stroke-width="3" stroke-linecap="round"/>
          <!-- Electric Car Outline -->
          <path d="M20 52C20 52 30 35 55 35C80 35 105 42 120 52H20Z" fill="#1e3a8a"/>
          <circle cx="40" cy="54" r="8" fill="#0f172a" stroke="#ffffff" stroke-width="2"/>
          <circle cx="100" cy="54" r="8" fill="#0f172a" stroke="#ffffff" stroke-width="2"/>
        </svg>
      </div>
    </div>

    <!-- Invoice Summary Strip -->
    <div class="summary-strip">
      <div class="summary-badge">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
          <polyline points="10 9 9 9 8 9"/>
        </svg>
        INVOICE SUMMARY
      </div>
      <div class="summary-items">
        <div class="summary-item">
          <div class="summary-item-content">
            <label>Invoice No</label>
            <value>${invoice.invoice_number || 'N/A'}</value>
          </div>
        </div>

        <div class="summary-item">
          <div class="summary-item-content">
            <label>Bill Date</label>
            <value>${invoice.invoice_date || invoice.paid_at || 'N/A'}</value>
          </div>
        </div>

        <div class="summary-item">
          <div class="summary-item-content">
            <label>Payment Status</label>
            <value style="color: #047857;">✓ Paid</value>
          </div>
        </div>

        <div class="summary-item">
          <div class="summary-item-content">
            <label>Payment Method</label>
            <value>${invoice.payment_method || 'UPI'}</value>
          </div>
        </div>
      </div>
    </div>

    <!-- Main Grid: Left Column Details & Right Column Cost Breakdown -->
    <div class="main-grid">
      <div class="left-column">

        <!-- 1. USER DETAILS -->
        <div class="card">
          <div class="card-header">
            <div class="card-header-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                <circle cx="12" cy="7" r="4"/>
              </svg>
            </div>
            <div class="card-title">User Details</div>
          </div>
          <div class="card-rows">
            <div class="row"><span class="lbl">Full Name</span><span class="val">${customerName}</span></div>
            <div class="row"><span class="lbl">User ID</span><span class="val">${customerId}</span></div>
            <div class="row"><span class="lbl">Email</span><span class="val">${customerEmail}</span></div>
            <div class="row"><span class="lbl">Mobile Number</span><span class="val">${customerPhone}</span></div>
          </div>
        </div>

        <!-- 2. CHARGING SESSION DETAILS -->
        <div class="card">
          <div class="card-header">
            <div class="card-header-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2">
                <rect x="2" y="7" width="20" height="15" rx="2" ry="2"/>
                <polyline points="17 2 12 7 7 2"/>
              </svg>
            </div>
            <div class="card-title">Charging Session Details</div>
          </div>
          <div class="card-rows">
            <div class="row"><span class="lbl">Charging ID</span><span class="val">CHG-${session.id || 'N/A'}</span></div>
            <div class="row"><span class="lbl">Station Name</span><span class="val">${station.name || 'EV Station'}</span></div>
            <div class="row"><span class="lbl">Station ID</span><span class="val">ST-${station.id || 'N/A'}</span></div>
            <div class="row"><span class="lbl">Charger Name</span><span class="val">${charger.name || 'Charger'}</span></div>
            <div class="row"><span class="lbl">Charger ID</span><span class="val">CR-${charger.id || 'N/A'}</span></div>
            <div class="row"><span class="lbl">Connector Type</span><span class="val">${charger.connector_type || 'Type 2'}</span></div>
            <div class="row"><span class="lbl">Start Time</span><span class="val">${session.start_time || 'N/A'}</span></div>
            <div class="row"><span class="lbl">End Time</span><span class="val">${session.end_time || 'N/A'}</span></div>
            <div class="row"><span class="lbl">Charging Duration</span><span class="val">${sessionDuration}</span></div>
            <div class="row"><span class="lbl">Energy Delivered</span><span class="val"><strong>${energyDelivered} kWh</strong></span></div>
            <div class="row"><span class="lbl">Tariff</span><span class="val">₹${tariffRate} / kWh</span></div>
          </div>
        </div>

        <!-- 3. OPERATOR & STATION DETAILS -->
        <div class="card">
          <div class="card-header">
            <div class="card-header-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2">
                <path d="M3 21h18M3 7v14M21 7v14M6 18h12M6 14h12M6 10h12M9 3h6v4H9z"/>
              </svg>
            </div>
            <div class="card-title">Operator & Station Details</div>
          </div>
          <div class="card-rows">
            <div class="row"><span class="lbl">Station Address</span><span class="val">${station.address || 'N/A'}</span></div>
            <div class="row"><span class="lbl">Station Handled By</span><span class="val">${stationHandledBy}</span></div>
            <div class="row"><span class="lbl">Operator Name</span><span class="val">${operatorName}</span></div>
            <div class="row"><span class="lbl">Operator ID</span><span class="val">${operatorId}</span></div>
            <div class="row"><span class="lbl">Operator Contact</span><span class="val">${operatorContact}</span></div>
            <div class="row"><span class="lbl">Operator Email</span><span class="val">${operatorEmail}</span></div>
          </div>
        </div>

        <!-- 4. HELP & SUPPORT -->
        <div class="card">
          <div class="card-header">
            <div class="card-header-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2">
                <path d="M3 18v-6a9 9 0 0 1 18 0v6"/>
                <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>
              </svg>
            </div>
            <div class="card-title">Help & Support</div>
          </div>
          <div class="card-rows">
            <div class="row"><span class="lbl">For Help Contact</span><span class="val">${supportName}</span></div>
            <div class="row"><span class="lbl">Helpline</span><span class="val">${supportPhone}</span></div>
            <div class="row"><span class="lbl">Support Email</span><span class="val">${supportEmail}</span></div>
            <div class="row"><span class="lbl">Website</span><span class="val" style="color: #2563eb;">${supportWebsite}</span></div>
          </div>
        </div>

      </div>

      <!-- Right Column: COST BREAKDOWN -->
      <div class="right-column">
        <div class="cost-card">
          <div>
            <div class="cost-header">
              <div class="cost-header-icon">₹</div>
              <div class="cost-title">Cost Breakdown</div>
            </div>

            <div class="cost-list">
              <!-- Energy Charge -->
              <div class="cost-row">
                <div class="cost-icon">⚡</div>
                <div class="cost-detail">
                  <div class="cost-label">Energy Charge</div>
                  <div class="cost-subtext">(${energyDelivered} kWh × ₹${tariffRate})</div>
                </div>
                <div class="cost-amount">₹${energyCharge}</div>
              </div>

              <!-- Service Fee -->
              <div class="cost-row">
                <div class="cost-icon">P</div>
                <div class="cost-detail">
                  <div class="cost-label">Parking / Service Fee</div>
                </div>
                <div class="cost-amount">₹0.00</div>
              </div>

              <div class="cost-divider"></div>

              <!-- Subtotal -->
              <div class="cost-row">
                <div class="cost-icon">🧾</div>
                <div class="cost-detail">
                  <div class="cost-label">Subtotal</div>
                </div>
                <div class="cost-amount">₹${totalAmount}</div>
              </div>

              <!-- GST -->
              <div class="cost-row">
                <div class="cost-icon">%</div>
                <div class="cost-detail">
                  <div class="cost-label">GST / Taxes</div>
                </div>
                <div class="cost-amount" style="font-size: 11px; color: #64748b;">Not applied (₹0.00)</div>
              </div>
            </div>
          </div>

          <!-- Big Total Box at Bottom -->
          <div class="total-box">
            <div class="total-title">Total Cost</div>
            <div class="total-value">₹${totalAmount}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="footer">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="#10b981">
        <path d="M11 20A7 7 0 0 1 4 13C4 8.5 8 2.5 12 2c.5 3.5 3 6.5 6 9a7 7 0 0 1-7 9z"/>
      </svg>
      Thank you for using EV-Chargex. This is a computer-generated bill.
    </div>
  </div>
</body>
</html>
  `;
}

module.exports = {
  renderInvoiceHtml,
};

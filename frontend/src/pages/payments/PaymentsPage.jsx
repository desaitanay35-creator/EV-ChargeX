import { useCallback, useState, useEffect } from "react";
import { FaCreditCard, FaDownload, FaEnvelope, FaFilePdf, FaReceipt, FaRupeeSign, FaShieldAlt, FaWallet } from "react-icons/fa";
import { toast } from "react-toastify";

import { EmptyState, ErrorState, Field, FormActions, LoadingState, Modal, PageHeader, StatusBadge } from "../../components/ui/UI";
import useResource from "../../hooks/useResource";
import { getApiError } from "../../services/api";
import evService, { toList } from "../../services/evService";
import { formatCurrency, formatDate, titleCase } from "../../utils/format";

function PaymentsPage() {
  const loader = useCallback(() => evService.payments.list(), []);
  const { data, loading, error, refresh } = useResource(loader);

  const [selected, setSelected] = useState(null);
  const [step, setStep] = useState(1); // 1: Method Select, 2: OTP Entry, 3: Success Result
  const [method, setMethod] = useState("UPI");
  const [otp, setOtp] = useState("");
  const [saving, setSaving] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [completedInfo, setCompletedInfo] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const payments = toList(data);

  // Timer countdown effect for OTP resend cooldown
  useEffect(() => {
    let timer = null;
    if (cooldown > 0) {
      timer = setInterval(() => {
        setCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [cooldown]);

  const handleRequestOTP = async (event) => {
    event.preventDefault();
    if (!selected || saving) return;
    setSaving(true);
    try {
      const res = await evService.requestPaymentOTP(selected.id, method);
      toast.success("Verification code sent to your email.");
      setMaskedEmail(res.masked_email || "registered email");
      setCooldown(res.resend_available_in_seconds || 60);
      setOtp("");
      setStep(2);
    } catch (requestError) {
      toast.error(getApiError(requestError, "We could not send the verification email. Please check your registered email or try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyOTP = async (event) => {
    event.preventDefault();
    if (!selected || saving) return;
    if (otp.trim().length !== 4) {
      toast.error("Please enter a valid 4-digit verification code.");
      return;
    }
    setSaving(true);
    try {
      const res = await evService.verifyPaymentOTP(selected.id, otp.trim());
      toast.success("Payment confirmed successfully!");
      setCompletedInfo(res);
      setStep(3);
      refresh();
    } catch (requestError) {
      toast.error(getApiError(requestError, "The verification code is incorrect or expired."));
    } finally {
      setSaving(false);
    }
  };

  const handleResendOTP = async () => {
    if (cooldown > 0 || saving || !selected) return;
    setSaving(true);
    try {
      const res = await evService.requestPaymentOTP(selected.id, method);
      toast.success("A new verification code has been sent.");
      setCooldown(res.resend_available_in_seconds || 60);
      setOtp("");
    } catch (requestError) {
      toast.error(getApiError(requestError, "Failed to resend verification code."));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadInvoice = async (paymentId, invoiceNumber) => {
    try {
      const response = await evService.downloadInvoicePdf(paymentId);
      const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `EV-Chargex_Invoice_${invoiceNumber || paymentId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Invoice PDF downloaded.");
    } catch (err) {
      toast.error(getApiError(err, "Failed to download invoice PDF."));
    }
  };

  const handleResendEmail = async (paymentId) => {
    try {
      await evService.resendInvoiceEmail(paymentId);
      toast.success("Invoice email sent to your registered address.");
    } catch (err) {
      toast.error(getApiError(err, "Failed to resend invoice email."));
    }
  };

  const closeModal = () => {
    setSelected(null);
    setStep(1);
    setOtp("");
    setCompletedInfo(null);
  };

  if (loading) return <LoadingState label="Loading payment records..." />;
  if (error) return <ErrorState message={getApiError(error)} onRetry={refresh} />;

  const totalPaid = payments
    .filter((p) => p.payment_status === "SUCCESS")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const pendingBalance = payments
    .filter((p) => p.payment_status === "PENDING")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const filteredPayments = payments.filter((p) => {
    if (statusFilter === "SUCCESS") return p.payment_status === "SUCCESS";
    if (statusFilter === "PENDING") return p.payment_status === "PENDING";
    return true;
  });

  return (
    <section className="payments-page">
      <PageHeader
        eyebrow="Billing & Verification"
        title="Payments"
        description="Settle completed charging sessions with secure OTP email verification and official PDF invoices."
      />

      {/* 1. Summary Metric Cards */}
      <div className="payment-summary-grid">
        <article className="payment-summary-card">
          <div className="payment-summary-icon green">
            <FaWallet />
          </div>
          <div>
            <p className="payment-summary-label">Total Paid</p>
            <h3 className="payment-summary-value">{formatCurrency(totalPaid)}</h3>
          </div>
        </article>

        <article className="payment-summary-card">
          <div className="payment-summary-icon amber">
            <FaRupeeSign />
          </div>
          <div>
            <p className="payment-summary-label">Pending Balance</p>
            <h3 className="payment-summary-value">{formatCurrency(pendingBalance)}</h3>
          </div>
        </article>

        <article className="payment-summary-card">
          <div className="payment-summary-icon blue">
            <FaReceipt />
          </div>
          <div>
            <p className="payment-summary-label">Transactions</p>
            <h3 className="payment-summary-value">{payments.length}</h3>
          </div>
        </article>
      </div>

      {/* 2. Section Header & Filter Tabs */}
      <div className="payment-history-header">
        <div>
          <h2 className="payment-history-title">Payment History</h2>
          <p className="payment-history-subtitle">Review completed, pending and failed charging-session payments.</p>
        </div>

        <div className="payment-filter-tabs">
          <button
            type="button"
            className={`payment-filter-btn ${statusFilter === "ALL" ? "active" : ""}`}
            onClick={() => setStatusFilter("ALL")}
          >
            All ({payments.length})
          </button>
          <button
            type="button"
            className={`payment-filter-btn ${statusFilter === "SUCCESS" ? "active" : ""}`}
            onClick={() => setStatusFilter("SUCCESS")}
          >
            Completed ({payments.filter(p => p.payment_status === "SUCCESS").length})
          </button>
          <button
            type="button"
            className={`payment-filter-btn ${statusFilter === "PENDING" ? "active" : ""}`}
            onClick={() => setStatusFilter("PENDING")}
          >
            Pending ({payments.filter(p => p.payment_status === "PENDING").length})
          </button>
        </div>
      </div>

      {/* 3. Payments List */}
      {filteredPayments.length ? (
        <div className="payment-list">
          {filteredPayments.map((payment) => (
            <article className="payment-card" key={payment.id}>
              {/* Column 1: Icon */}
              <div className="payment-card-icon">
                <FaCreditCard />
              </div>

              {/* Column 2: Main Details & Amount */}
              <div className="payment-card-main">
                <div className="payment-card-top-labels">
                  <span className="payment-id">Payment #{payment.id}</span>
                  <span className="dot-sep">•</span>
                  <span className="session-id">Charging Session #{payment.charging_session || "—"}</span>
                </div>
                <h2 className="payment-card-amount">{formatCurrency(payment.amount)}</h2>
              </div>

              {/* Column 3: Metadata & Status */}
              <div className="payment-card-meta">
                <div className="payment-meta-row" style={{ marginBottom: "2px" }}>
                  <StatusBadge value={payment.payment_status} />
                </div>
                <div className="payment-meta-row">
                  <span className="meta-label">Paid on:</span>
                  <span className="meta-value">
                    {formatDate(payment.paid_at || payment.created_at, { hour: "numeric", minute: "2-digit" })}
                  </span>
                </div>
                <div className="payment-meta-row">
                  <span className="meta-label">Method:</span>
                  <span className="meta-value">
                    {payment.payment_method ? titleCase(payment.payment_method) : "Method not selected"}
                  </span>
                </div>
                {payment.transaction_id && (
                  <div className="payment-meta-row">
                    <span className="meta-label">Txn ID:</span>
                    <span className="meta-value font-mono" title={payment.transaction_id}>
                      {payment.transaction_id}
                    </span>
                  </div>
                )}
                {payment.invoice_number && (
                  <div className="payment-meta-row">
                    <span className="meta-label">Invoice:</span>
                    <span className="meta-value invoice-accent" title={payment.invoice_number}>
                      {payment.invoice_number}
                    </span>
                  </div>
                )}
              </div>

              {/* Column 4: Actions */}
              <div className="payment-card-actions">
                {payment.payment_status === "PENDING" && (
                  <button
                    className="primary-button"
                    onClick={() => {
                      setSelected(payment);
                      setMethod("UPI");
                      setStep(1);
                    }}
                    type="button"
                  >
                    Pay now
                  </button>
                )}

                {payment.payment_status === "SUCCESS" && (
                  <>
                    <button
                      className="secondary-button"
                      onClick={() => handleDownloadInvoice(payment.id, payment.invoice_number)}
                      type="button"
                      style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}
                    >
                      <FaDownload aria-hidden="true" /> Download PDF
                    </button>

                    <button
                      className="secondary-button"
                      onClick={() => handleResendEmail(payment.id)}
                      type="button"
                      style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px" }}
                    >
                      <FaEnvelope aria-hidden="true" /> Resend Email
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No payment records found"
          message={statusFilter === "ALL" ? "A payment is generated when a charging session is completed." : `No ${statusFilter.toLowerCase()} payment records found.`}
        />
      )}

      {/* 4. Payment OTP Modal */}
      {selected && (
        <Modal
          title={step === 1 ? "Complete Payment" : step === 2 ? "Verify Payment OTP" : "Payment Successful"}
          description={
            step === 1
              ? `Select payment method for charging session #${selected.charging_session || selected.id}.`
              : step === 2
              ? `Enter the 4-digit verification code sent to ${maskedEmail}.`
              : "Your payment has been verified and official PDF invoice generated."
          }
          onClose={closeModal}
        >
          {step === 1 && (
            <form className="form-grid" onSubmit={handleRequestOTP}>
              <Field label="Select Payment Method" full>
                <select onChange={(event) => setMethod(event.target.value)} value={method}>
                  <option value="UPI">UPI (Google Pay, PhonePe, Paytm)</option>
                  <option value="DEBIT_CARD">Debit Card / ATM Card</option>
                </select>
              </Field>

              <div className="payment-confirm field-full" style={{ padding: "14px 16px", background: "rgba(14, 23, 36, 0.8)", borderRadius: "12px", border: "1px solid rgba(148, 163, 184, 0.2)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <span style={{ color: "#94a3b8", fontSize: "13px" }}>Amount Due:</span>
                  <strong style={{ fontSize: "20px", color: "#22c55e", fontWeight: 800 }}>{formatCurrency(selected.amount)}</strong>
                </div>
                <small style={{ color: "#94a3b8", display: "block", marginTop: "4px", fontSize: "12px" }}>
                  🔒 An OTP verification code will be sent to your registered email to authorize this payment.
                </small>
              </div>

              <FormActions
                loading={saving}
                onCancel={closeModal}
                submitLabel={saving ? "Sending Code..." : "Send Verification Code"}
              />
            </form>
          )}

          {step === 2 && (
            <form className="form-grid" onSubmit={handleVerifyOTP}>
              <div className="field-full" style={{ textAlign: "center", margin: "12px 0" }}>
                <label style={{ display: "block", marginBottom: "10px", fontWeight: 600, color: "#f8fafc", fontSize: "14px" }}>
                  Enter 4-Digit Verification Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="• • • •"
                  style={{
                    fontSize: "30px",
                    letterSpacing: "14px",
                    textAlign: "center",
                    padding: "10px 16px",
                    width: "220px",
                    borderRadius: "10px",
                    border: "2px solid #22c55e",
                    background: "rgba(15, 23, 42, 0.9)",
                    color: "#22c55e",
                    fontWeight: 800,
                  }}
                  autoFocus
                />
              </div>

              <div className="field-full" style={{ textAlign: "center", fontSize: "13px", color: "#94a3b8" }}>
                Code expires in 5 minutes. Didn't receive the email?{" "}
                {cooldown > 0 ? (
                  <span style={{ fontWeight: 600, color: "#22c55e" }}>Resend in {cooldown}s</span>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOTP}
                    style={{ background: "none", border: "none", color: "#22c55e", fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}
                  >
                    Resend Code
                  </button>
                )}
              </div>

              <div className="field-full" style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setStep(1)}
                  style={{ flex: 1 }}
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving || otp.length !== 4}
                  style={{ flex: 2 }}
                >
                  {saving ? "Verifying OTP..." : "Verify & Pay Now"}
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <div style={{ textAlign: "center", padding: "16px 0" }}>
              <div style={{ fontSize: "48px", color: "#22c55e", marginBottom: "8px" }}><FaShieldAlt /></div>
              <h3 style={{ fontSize: "20px", fontWeight: 800, color: "#f8fafc" }}>Payment Completed Successfully!</h3>
              <p style={{ color: "#94a3b8", margin: "8px 0 20px", fontSize: "13px", lineHeight: "1.6" }}>
                Transaction ID: <strong style={{ color: "#f8fafc" }}>{completedInfo?.transaction_id}</strong><br />
                Invoice Number: <strong style={{ color: "#22c55e" }}>{completedInfo?.invoice_number}</strong>
              </p>

              <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => handleDownloadInvoice(selected.id, completedInfo?.invoice_number)}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <FaFilePdf aria-hidden="true" /> Download Official PDF Invoice
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeModal}
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </section>
  );
}

export default PaymentsPage;

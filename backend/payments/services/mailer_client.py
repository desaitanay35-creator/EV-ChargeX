import base64
import requests
from django.conf import settings


def get_mailer_config():
    url = getattr(settings, "MAIL_SERVICE_URL", "http://127.0.0.1:8025")
    api_key = getattr(settings, "MAIL_SERVICE_INTERNAL_API_KEY", "dev-internal-secret-key-evchargex-2026")
    return url, api_key


def send_otp_email(to_email, user_name, otp, amount, payment_id, session_id, payment_method, expires_minutes=5):
    """
    Calls internal Node service POST /internal/mail/payment-otp to send 4-digit OTP email.
    """
    base_url, api_key = get_mailer_config()
    endpoint = f"{base_url.rstrip('/')}/internal/mail/payment-otp"
    headers = {
        "Content-Type": "application/json",
        "X-Internal-API-Key": api_key,
    }
    payload = {
        "to": to_email,
        "user_name": user_name,
        "otp": str(otp),
        "amount": f"{amount:.2f}" if hasattr(amount, "quantize") else str(amount),
        "payment_id": payment_id,
        "session_id": session_id,
        "payment_method": payment_method,
        "expires_minutes": expires_minutes,
    }

    try:
        response = requests.post(endpoint, json=payload, headers=headers, timeout=10)
        if response.status_code == 200:
            return True, response.json()
        return False, {"error": "SERVICE_ERROR", "status_code": response.status_code, "body": response.text}
    except Exception as e:
        return False, {"error": "CONNECTION_FAILED", "message": str(e)}


def generate_invoice_pdf(invoice_data):
    """
    Calls internal Node service POST /internal/pdf/invoice to render Puppeteer A4 PDF.
    Returns (success: bool, pdf_bytes_or_error_dict).
    """
    base_url, api_key = get_mailer_config()
    endpoint = f"{base_url.rstrip('/')}/internal/pdf/invoice"
    headers = {
        "Content-Type": "application/json",
        "X-Internal-API-Key": api_key,
    }

    try:
        response = requests.post(endpoint, json=invoice_data, headers=headers, timeout=20)
        if response.status_code == 200 and response.headers.get("Content-Type", "").startswith("application/pdf"):
            return True, response.content
        return False, {"error": "PDF_GENERATION_FAILED", "status_code": response.status_code, "body": response.text[:200]}
    except Exception as e:
        return False, {"error": "CONNECTION_FAILED", "message": str(e)}


def send_invoice_email(to_email, user_name, invoice_number, pdf_bytes, amount, station_name=""):
    """
    Calls internal Node service POST /internal/mail/payment-invoice with base64 PDF Buffer.
    """
    base_url, api_key = get_mailer_config()
    endpoint = f"{base_url.rstrip('/')}/internal/mail/payment-invoice"
    headers = {
        "Content-Type": "application/json",
        "X-Internal-API-Key": api_key,
    }

    pdf_base64 = base64.b64encode(pdf_bytes).decode("utf-8")
    payload = {
        "to": to_email,
        "user_name": user_name,
        "invoice_number": invoice_number,
        "pdf_base64": pdf_base64,
        "amount": f"{amount:.2f}" if hasattr(amount, "quantize") else str(amount),
        "station_name": station_name,
    }

    try:
        response = requests.post(endpoint, json=payload, headers=headers, timeout=15)
        if response.status_code == 200:
            return True, response.json()
        return False, {"error": "MAIL_DELIVERY_FAILED", "status_code": response.status_code, "body": response.text}
    except Exception as e:
        return False, {"error": "CONNECTION_FAILED", "message": str(e)}

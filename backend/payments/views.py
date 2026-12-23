import os
import secrets
import uuid
from decimal import Decimal
from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import transaction
from django.http import HttpResponse, Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Payment, PaymentOTP
from .serializers import PaymentSerializer
from .services.invoice_data import build_invoice_data
from .services.mailer_client import generate_invoice_pdf, send_invoice_email, send_otp_email
from notifications.models import Notification


def mask_email(email):
    if not email or "@" not in email:
        return "a*****@example.com"
    name, domain = email.split("@", 1)
    if len(name) <= 2:
        masked_name = name[0] + "*"
    else:
        masked_name = name[0] + "*" * (len(name) - 2) + name[-1]
    return f"{masked_name}@{domain}"


class PaymentListCreateView(generics.ListCreateAPIView):
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Payment.objects.filter(user=self.request.user).order_by("-id")

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class PaymentDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Payment.objects.filter(user=self.request.user)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def pay_now(request):
    """
    Legacy payment trigger - delegates to request_otp or completes payment.
    """
    payment_id = request.data.get("payment_id")
    payment_method = request.data.get("payment_method", "UPI")

    if not payment_id:
        return Response({"error": "payment_id is required."}, status=400)

    request.data["payment_method"] = payment_method
    return request_otp(request._request, payment_id=payment_id)



@api_view(["POST"])
@permission_classes([IsAuthenticated])
def request_otp(request, payment_id):
    user = request.user
    if not user.email:
        return Response(
            {"error": "Please register an email address on your profile before requesting a payment OTP."},
            status=status.HTTP_400_BAD_REQUEST
        )

    payment_method = request.data.get("payment_method")
    if payment_method not in ["UPI", "DEBIT_CARD"]:
        return Response(
            {"error": "Invalid or unsupported payment method. Choose UPI or DEBIT_CARD."},
            status=status.HTTP_400_BAD_REQUEST
        )

    payment = get_object_or_404(Payment, id=payment_id, user=user)

    if payment.payment_status == "SUCCESS":
        return Response(
            {"error": "This payment has already been completed.", "payment_status": payment.payment_status},
            status=status.HTTP_400_BAD_REQUEST
        )

    if payment.payment_status != "PENDING":
        return Response(
            {"error": f"Cannot request OTP for payment in status {payment.payment_status}."},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Check Resend Window & Max Resends
    cooldown_seconds = getattr(settings, "PAYMENT_OTP_RESEND_COOLDOWN_SECONDS", 60)
    max_resends = getattr(settings, "PAYMENT_OTP_MAX_RESENDS", 5)

    recent_otps = PaymentOTP.objects.filter(payment=payment).order_by("-id")
    resend_count = recent_otps.count()

    if resend_count >= max_resends:
        return Response(
            {"error": "Maximum verification code requests exceeded for this payment. Please contact support."},
            status=status.HTTP_429_TOO_MANY_REQUESTS
        )

    last_otp = recent_otps.first()
    if last_otp:
        time_since_sent = (timezone.now() - last_otp.last_sent_at).total_seconds()
        if time_since_sent < cooldown_seconds:
            wait_time = int(cooldown_seconds - time_since_sent)
            return Response(
                {"error": f"Please wait {wait_time} seconds before requesting another code.", "resend_available_in_seconds": wait_time},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

    # Generate 4-digit OTP using cryptographically secure secrets module
    plain_otp = secrets.randbelow(9000) + 1000
    otp_hash = make_password(str(plain_otp))
    expiry_minutes = getattr(settings, "PAYMENT_OTP_EXPIRY_MINUTES", 5)
    expires_at = timezone.now() + timezone.timedelta(minutes=expiry_minutes)

    session_id = payment.charging_session.id if payment.charging_session else None

    # Create new PaymentOTP challenge in PENDING state (inactive until email succeeds)
    new_challenge = PaymentOTP.objects.create(
        payment=payment,
        user=user,
        payment_method=payment_method,
        otp_hash=otp_hash,
        purpose="PAYMENT_CONFIRMATION",
        expires_at=expires_at,
        attempt_count=0,
        max_attempts=getattr(settings, "PAYMENT_OTP_MAX_ATTEMPTS", 5),
        resend_count=resend_count + 1,
        delivery_status="PENDING",
        is_active=False
    )

    # Call internal Node mail service OUTSIDE database lock
    email_sent, mail_response = send_otp_email(
        to_email=user.email,
        user_name=user.get_full_name() or user.username,
        otp=plain_otp,
        amount=payment.amount,
        payment_id=payment.id,
        session_id=session_id,
        payment_method=payment_method,
        expires_minutes=expiry_minutes
    )

    if not email_sent:
        # Mark new challenge FAILED and leave inactive. Previous usable OTP remains active!
        new_challenge.delivery_status = "FAILED"
        new_challenge.is_active = False
        new_challenge.save()
        return Response(
            {"error": "We could not send the verification email. Please check your registered email or try again."},
            status=status.HTTP_502_BAD_GATEWAY
        )

    # Email delivery SUCCEEDED! Deactivate prior active OTP records and activate new challenge.
    PaymentOTP.objects.filter(payment=payment, is_active=True).update(is_active=False)
    new_challenge.delivery_status = "SENT"
    new_challenge.is_active = True
    new_challenge.save()

    return Response({
        "message": "A verification code has been sent to your registered email.",
        "masked_email": mask_email(user.email),
        "expires_in_seconds": expiry_minutes * 60,
        "resend_available_in_seconds": cooldown_seconds,
    }, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def verify_otp(request, payment_id):
    user = request.user
    otp_input = str(request.data.get("otp", "")).strip()

    if not otp_input or len(otp_input) != 4 or not otp_input.isdigit():
        return Response(
            {"error": "Please enter a valid 4-digit verification code."},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Check if payment exists
    payment = get_object_or_404(Payment, id=payment_id, user=user)

    # Idempotency check: if already SUCCESS, return existing payment state safely
    if payment.payment_status == "SUCCESS":
        return Response({
            "message": "Payment was already completed.",
            "payment": PaymentSerializer(payment).data,
            "invoice_number": payment.invoice_number,
            "transaction_id": payment.transaction_id,
        }, status=status.HTTP_200_OK)

    # Transaction Boundary 1: Atomic DB Lock to verify & mark Payment SUCCESS
    with transaction.atomic():
        payment = Payment.objects.select_for_update().get(id=payment_id, user=user)
        
        if payment.payment_status == "SUCCESS":
            return Response({
                "message": "Payment was already completed.",
                "payment": PaymentSerializer(payment).data,
                "invoice_number": payment.invoice_number,
                "transaction_id": payment.transaction_id,
            }, status=status.HTTP_200_OK)

        challenge = PaymentOTP.objects.filter(payment=payment, is_active=True).order_by("-id").first()

        if not challenge:
            return Response(
                {"error": "No active verification code found. Please request a new code."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if timezone.now() > challenge.expires_at:
            challenge.is_active = False
            challenge.save()
            return Response(
                {"error": "This verification code has expired. Request a new code."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if challenge.attempt_count >= challenge.max_attempts:
            challenge.is_active = False
            challenge.save()
            return Response(
                {"error": "Too many incorrect attempts. Request a new code."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Verify OTP hash using Django check_password
        if not check_password(otp_input, challenge.otp_hash):
            challenge.attempt_count += 1
            if challenge.attempt_count >= challenge.max_attempts:
                challenge.is_active = False
            challenge.save()
            return Response(
                {"error": "The verification code is incorrect."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Hash matches! Consume OTP & mark Payment SUCCESS
        now = timezone.now()
        challenge.verified_at = now
        challenge.consumed_at = now
        challenge.is_active = False
        challenge.save()

        # Update Payment
        payment.payment_method = challenge.payment_method
        payment.payment_status = "SUCCESS"
        if not payment.transaction_id:
            payment.transaction_id = f"TXN-{uuid.uuid4().hex[:10].upper()}"
        if not payment.invoice_number:
            payment.invoice_number = f"INV-ECX-{now.year}-{payment.id:07d}"
        payment.paid_at = now
        payment.invoice_email_status = "PENDING"
        payment.save()

    # DB TRANSACTION COMMITTED! Payment is permanently SUCCESS.

    # Step 2: Generate PDF Invoice & Send Email OUTSIDE DB lock
    invoice_data = build_invoice_data(payment)
    pdf_generated, pdf_res = generate_invoice_pdf(invoice_data)

    pdf_bytes = None
    if pdf_generated and isinstance(pdf_res, bytes):
        pdf_bytes = pdf_res
        filename = f"invoices/{now.year}/EV-Chargex_Invoice_{payment.invoice_number}.pdf"
        saved_path = default_storage.save(filename, ContentFile(pdf_bytes))
        
        payment.invoice_file = saved_path
        payment.invoice_generated_at = timezone.now()
        payment.save(update_fields=["invoice_file", "invoice_generated_at"])

    # Attempt Invoice Email delivery
    email_sent = False
    if pdf_bytes:
        station_name = payment.charging_session.charger.station.station_name if (payment.charging_session and payment.charging_session.charger) else ""
        email_sent, mail_res = send_invoice_email(
            to_email=user.email,
            user_name=user.get_full_name() or user.username,
            invoice_number=payment.invoice_number,
            pdf_bytes=pdf_bytes,
            amount=payment.amount,
            station_name=station_name
        )

    # Update delivery status in quick isolated update
    payment.invoice_email_attempts += 1
    payment.invoice_email_last_attempt_at = timezone.now()
    if email_sent:
        payment.invoice_email_status = "SENT"
        payment.invoice_email_sent_at = timezone.now()
        payment.invoice_email_error_code = None
    else:
        payment.invoice_email_status = "FAILED"
        payment.invoice_email_error_code = "MAIL_DELIVERY_FAILED"
    payment.save(update_fields=["invoice_email_attempts", "invoice_email_last_attempt_at", "invoice_email_status", "invoice_email_sent_at", "invoice_email_error_code"])

    # Create in-app notification if not already created
    if not Notification.objects.filter(user=user, message__contains=payment.invoice_number).exists():
        Notification.objects.create(
            user=user,
            notification_type="PAYMENT",
            title="Payment Successful",
            message=f"Your payment of ₹{payment.amount:.2f} was completed successfully. Invoice {payment.invoice_number} has been generated."
        )

    return Response({
        "message": "Payment Successful",
        "payment": PaymentSerializer(payment).data,
        "invoice_number": payment.invoice_number,
        "transaction_id": payment.transaction_id,
        "email_delivery_status": payment.invoice_email_status,
    }, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def resend_invoice(request, payment_id):
    user = request.user
    payment = get_object_or_404(Payment, id=payment_id, user=user)

    if payment.payment_status != "SUCCESS":
        return Response(
            {"error": "Invoice email can only be sent for completed payments."},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Load existing PDF or generate new PDF
    pdf_bytes = None
    if payment.invoice_file and default_storage.exists(payment.invoice_file.name):
        with default_storage.open(payment.invoice_file.name, "rb") as f:
            pdf_bytes = f.read()
    else:
        invoice_data = build_invoice_data(payment)
        pdf_generated, pdf_res = generate_invoice_pdf(invoice_data)
        if pdf_generated and isinstance(pdf_res, bytes):
            pdf_bytes = pdf_res
            filename = f"invoices/{timezone.now().year}/EV-Chargex_Invoice_{payment.invoice_number}.pdf"
            saved_path = default_storage.save(filename, ContentFile(pdf_bytes))
            payment.invoice_file = saved_path
            payment.invoice_generated_at = timezone.now()
            payment.save(update_fields=["invoice_file", "invoice_generated_at"])

    if not pdf_bytes:
        return Response(
            {"error": "Failed to generate or retrieve PDF invoice."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

    station_name = payment.charging_session.charger.station.station_name if (payment.charging_session and payment.charging_session.charger) else ""
    email_sent, mail_res = send_invoice_email(
        to_email=user.email,
        user_name=user.get_full_name() or user.username,
        invoice_number=payment.invoice_number,
        pdf_bytes=pdf_bytes,
        amount=payment.amount,
        station_name=station_name
    )

    payment.invoice_email_attempts += 1
    payment.invoice_email_last_attempt_at = timezone.now()
    if email_sent:
        payment.invoice_email_status = "SENT"
        payment.invoice_email_sent_at = timezone.now()
        payment.invoice_email_error_code = None
        payment.save(update_fields=["invoice_email_attempts", "invoice_email_last_attempt_at", "invoice_email_status", "invoice_email_sent_at", "invoice_email_error_code"])
        return Response({"message": "Invoice email has been sent successfully."})
    else:
        payment.invoice_email_status = "FAILED"
        payment.invoice_email_error_code = "RESEND_FAILED"
        payment.save(update_fields=["invoice_email_attempts", "invoice_email_last_attempt_at", "invoice_email_status", "invoice_email_error_code"])
        return Response({"error": "Failed to send invoice email. Please try again later."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def download_invoice(request, payment_id):
    user = request.user
    if user.role == "ADMIN":
        payment = get_object_or_404(Payment, id=payment_id)
    else:
        payment = get_object_or_404(Payment, id=payment_id, user=user)

    if payment.payment_status != "SUCCESS":
        return Response(
            {"error": "Invoice is only available for completed payments."},
            status=status.HTTP_400_BAD_REQUEST
        )

    pdf_bytes = None
    if payment.invoice_file and default_storage.exists(payment.invoice_file.name):
        with default_storage.open(payment.invoice_file.name, "rb") as f:
            pdf_bytes = f.read()
    else:
        invoice_data = build_invoice_data(payment)
        pdf_generated, pdf_res = generate_invoice_pdf(invoice_data)
        if pdf_generated and isinstance(pdf_res, bytes):
            pdf_bytes = pdf_res
            filename = f"invoices/{timezone.now().year}/EV-Chargex_Invoice_{payment.invoice_number}.pdf"
            saved_path = default_storage.save(filename, ContentFile(pdf_bytes))
            payment.invoice_file = saved_path
            payment.invoice_generated_at = timezone.now()
            payment.save(update_fields=["invoice_file", "invoice_generated_at"])

    if not pdf_bytes:
        raise Http404("Invoice PDF could not be generated.")

    filename = f"EV-Chargex_Invoice_{payment.invoice_number}.pdf"
    response = HttpResponse(pdf_bytes, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def regenerate_invoice(request, payment_id):
    user = request.user
    if user.role == "ADMIN":
        payment = get_object_or_404(Payment, id=payment_id)
    else:
        payment = get_object_or_404(Payment, id=payment_id, user=user)

    if payment.payment_status != "SUCCESS":
        return Response(
            {"error": "Invoice can only be regenerated for completed payments."},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Rebuild invoice payload strictly from current database records
    invoice_data = build_invoice_data(payment)
    pdf_generated, pdf_res = generate_invoice_pdf(invoice_data)

    if not pdf_generated or not isinstance(pdf_res, bytes):
        return Response(
            {"error": "Failed to regenerate PDF invoice."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

    # Overwrite old PDF file safely if it exists
    filename = f"invoices/{timezone.now().year}/EV-Chargex_Invoice_{payment.invoice_number}.pdf"
    if payment.invoice_file and default_storage.exists(payment.invoice_file.name):
        default_storage.delete(payment.invoice_file.name)

    saved_path = default_storage.save(filename, ContentFile(pdf_res))
    payment.invoice_file = saved_path
    payment.invoice_generated_at = timezone.now()
    payment.save(update_fields=["invoice_file", "invoice_generated_at"])

    return Response({
        "message": "Invoice PDF regenerated successfully.",
        "payment": PaymentSerializer(payment).data,
        "invoice_number": payment.invoice_number,
        "invoice_generated_at": payment.invoice_generated_at,
    }, status=status.HTTP_200_OK)
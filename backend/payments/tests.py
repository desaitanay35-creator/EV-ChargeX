from decimal import Decimal
from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from bookings.models import Booking
from charging.models import Charger, ChargingSession
from payments.models import Payment, PaymentOTP
from payments.services.invoice_data import build_invoice_data
from stations.models import Station
from vehicles.models import Vehicle

User = get_user_model()


class PaymentOTPAndInvoiceTests(TestCase):

    def setUp(self):
        self.user = User.objects.create_user(
            username="tanay_user",
            email="tanay@example.com",
            password="Password123!",
            first_name="Tanay",
            last_name="Desai",
            role="USER"
        )
        self.other_user = User.objects.create_user(
            username="other_user",
            email="other@example.com",
            password="Password123!",
            role="USER"
        )
        self.operator_user = User.objects.create_user(
            username="station_op",
            email="operator@example.com",
            password="Password123!",
            role="OPERATOR"
        )

        self.station = Station.objects.create(
            operator=self.operator_user,
            station_name="Jio-bp Pulse - NH48",
            address="Highway Plaza",
            city="Shamlaji",
            state="Gujarat",
            latitude=Decimal("23.00"),
            longitude=Decimal("72.00"),
            operator_name="Jio-bp Network"
        )

        self.charger = Charger.objects.create(
            station=self.station,
            charger_name="DC Fast Charger 1",
            charger_number="CHG-001",
            charger_type="DC",
            connector_type="CCS2",
            power_output_kw=Decimal("60.00"),
            price_per_kwh=Decimal("18.50")
        )

        self.vehicle = Vehicle.objects.create(
            user=self.user,
            vehicle_type="Car",
            brand="Tata",
            model="Nexon EV",
            registration_number="GJ01EV9999",
            battery_capacity=Decimal("40.50"),
            current_battery_percentage=Decimal("20.00"),
            connector_type="CCS2",
            efficiency=Decimal("0.15"),
            manufacturing_year=2024
        )

        self.booking = Booking.objects.create(
            user=self.user,
            vehicle=self.vehicle,
            trip=None,  # Charging-only booking with trip=null
            station=self.station,
            charger=self.charger,
            booking_date=timezone.now().date(),
            booking_start_time=timezone.now().time(),
            booking_end_time=(timezone.now() + timezone.timedelta(hours=1)).time(),
            estimated_duration=60,
            booking_status="COMPLETED"
        )

        self.session = ChargingSession.objects.create(
            booking=self.booking,
            charger=self.charger,
            vehicle=self.vehicle,
            start_time=timezone.now() - timezone.timedelta(minutes=45),
            end_time=timezone.now(),
            battery_before=Decimal("20.00"),
            battery_after=Decimal("80.00"),
            energy_consumed_kwh=Decimal("24.30"),
            charging_cost=Decimal("449.55"),
            session_status="COMPLETED"
        )

        self.payment = Payment.objects.create(
            user=self.user,
            charging_session=self.session,
            amount=Decimal("449.55"),
            payment_status="PENDING"
        )

        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    @patch("payments.views.send_otp_email")
    def test_request_otp_success_stores_method_in_challenge(self, mock_send_otp):
        mock_send_otp.return_value = (True, {"message_id": "test-123"})

        response = self.client.post(
            f"/api/payments/{self.payment.id}/request-otp/",
            {"payment_method": "UPI"},
            format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn("masked_email", response.data)
        mock_send_otp.assert_called_once()

        # Check PaymentOTP model record created with stored payment method
        otp_rec = PaymentOTP.objects.filter(payment=self.payment, is_active=True).first()
        self.assertIsNotNone(otp_rec)
        self.assertEqual(otp_rec.payment_method, "UPI")
        self.assertEqual(otp_rec.user, self.user)
        self.assertNotEqual(otp_rec.otp_hash, "4821")  # Hashed!

    def test_request_otp_non_owner_forbidden(self):
        other_client = APIClient()
        other_client.force_authenticate(user=self.other_user)

        response = other_client.post(
            f"/api/payments/{self.payment.id}/request-otp/",
            {"payment_method": "UPI"},
            format="json"
        )
        self.assertEqual(response.status_code, 404)

    @patch("payments.views.send_invoice_email")
    @patch("payments.views.generate_invoice_pdf")
    def test_verify_otp_valid_completes_payment_idempotently(self, mock_pdf, mock_email):
        mock_pdf.return_value = (True, b"%PDF-1.4 sample pdf bytes")
        mock_email.return_value = (True, {"message_id": "inv-123"})

        # Create active challenge with known hash
        otp_hash = make_password("4821")
        challenge = PaymentOTP.objects.create(
            payment=self.payment,
            user=self.user,
            payment_method="DEBIT_CARD",
            otp_hash=otp_hash,
            expires_at=timezone.now() + timezone.timedelta(minutes=5),
            is_active=True
        )

        response = self.client.post(
            f"/api/payments/{self.payment.id}/verify-otp/",
            {"otp": "4821"},
            format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["message"], "Payment Successful")
        
        # Verify payment updated
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.payment_status, "SUCCESS")
        self.assertEqual(self.payment.payment_method, "DEBIT_CARD")
        self.assertTrue(self.payment.transaction_id.startswith("TXN-"))
        self.assertTrue(self.payment.invoice_number.startswith("INV-ECX-"))

        # Verify Idempotence: repeat call returns same transaction & invoice
        res2 = self.client.post(
            f"/api/payments/{self.payment.id}/verify-otp/",
            {"otp": "4821"},
            format="json"
        )
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(res2.data["invoice_number"], self.payment.invoice_number)

    def test_verify_otp_incorrect_hash_increments_attempts(self):
        otp_hash = make_password("4821")
        challenge = PaymentOTP.objects.create(
            payment=self.payment,
            user=self.user,
            payment_method="UPI",
            otp_hash=otp_hash,
            expires_at=timezone.now() + timezone.timedelta(minutes=5),
            attempt_count=0,
            max_attempts=5,
            is_active=True
        )

        response = self.client.post(
            f"/api/payments/{self.payment.id}/verify-otp/",
            {"otp": "9999"},
            format="json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["error"], "The verification code is incorrect.")

        challenge.refresh_from_db()
        self.assertEqual(challenge.attempt_count, 1)

    @patch("payments.views.send_invoice_email")
    @patch("payments.views.generate_invoice_pdf")
    def test_mail_failure_preserves_payment_success(self, mock_pdf, mock_email):
        mock_pdf.return_value = (True, b"%PDF-1.4 sample pdf bytes")
        mock_email.return_value = (False, {"error": "SMTP_FAILED"})

        otp_hash = make_password("4821")
        PaymentOTP.objects.create(
            payment=self.payment,
            user=self.user,
            payment_method="UPI",
            otp_hash=otp_hash,
            expires_at=timezone.now() + timezone.timedelta(minutes=5),
            is_active=True
        )

        response = self.client.post(
            f"/api/payments/{self.payment.id}/verify-otp/",
            {"otp": "4821"},
            format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.payment_status, "SUCCESS")
        self.assertEqual(self.payment.invoice_email_status, "FAILED")

    def test_invoice_data_builder_reconciles_total_and_handles_trip_null(self):
        data = build_invoice_data(self.payment)

        self.assertEqual(data["schema_version"], "1.0")
        self.assertEqual(data["customer"]["email"], "tanay@example.com")
        self.assertEqual(data["customer"]["full_name"], "Tanay Desai")
        self.assertEqual(data["charging_session"]["booking_type"], "CHARGING_ONLY")
        self.assertIsNone(data["charging_session"]["trip_id"])
        self.assertEqual(data["cost"]["total"], f"{self.payment.amount:.2f}")
        self.assertEqual(data["cost"]["subtotal"], f"{self.payment.amount:.2f}")


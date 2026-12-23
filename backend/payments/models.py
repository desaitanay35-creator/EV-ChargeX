from django.db import models
from users.models import User
from charging.models import ChargingSession


class Payment(models.Model):

    PAYMENT_METHODS = (
        ("UPI", "UPI"),
        ("DEBIT_CARD", "Debit Card"),
        ("CASH", "Cash"),
    )

    STATUS = (
        ("PENDING", "Pending"),
        ("SUCCESS", "Success"),
        ("FAILED", "Failed"),
        ("REFUNDED", "Refunded"),
    )

    INVOICE_EMAIL_STATUS_CHOICES = (
        ("NOT_GENERATED", "Not Generated"),
        ("PENDING", "Pending"),
        ("SENT", "Sent"),
        ("FAILED", "Failed"),
    )

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE
    )

    charging_session = models.OneToOneField(
        ChargingSession,
        on_delete=models.CASCADE,
        null=True,
        blank=True
    )

    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    payment_method = models.CharField(
        max_length=20,
        choices=PAYMENT_METHODS,
        blank=True,
        null=True
    )

    payment_status = models.CharField(
        max_length=20,
        choices=STATUS,
        default="PENDING"
    )

    transaction_id = models.CharField(
        max_length=100,
        blank=True,
        null=True
    )

    paid_at = models.DateTimeField(
        blank=True,
        null=True
    )

    # Invoice & Delivery fields
    invoice_number = models.CharField(
        max_length=100,
        unique=True,
        blank=True,
        null=True
    )

    invoice_file = models.FileField(
        upload_to="invoices/%Y/",
        blank=True,
        null=True
    )

    invoice_generated_at = models.DateTimeField(
        blank=True,
        null=True
    )

    invoice_email_status = models.CharField(
        max_length=20,
        choices=INVOICE_EMAIL_STATUS_CHOICES,
        default="NOT_GENERATED"
    )

    invoice_email_sent_at = models.DateTimeField(
        blank=True,
        null=True
    )

    invoice_email_attempts = models.IntegerField(
        default=0
    )

    invoice_email_last_attempt_at = models.DateTimeField(
        blank=True,
        null=True
    )

    invoice_email_error_code = models.CharField(
        max_length=50,
        blank=True,
        null=True
    )

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    def __str__(self):
        return f"Payment #{self.id} - {self.payment_status}"


class PaymentOTP(models.Model):

    PURPOSE_CHOICES = (
        ("PAYMENT_CONFIRMATION", "Payment Confirmation"),
    )

    payment = models.ForeignKey(
        Payment,
        on_delete=models.CASCADE,
        related_name="otps"
    )

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE
    )

    payment_method = models.CharField(
        max_length=20,
        choices=Payment.PAYMENT_METHODS
    )

    otp_hash = models.CharField(
        max_length=255
    )

    purpose = models.CharField(
        max_length=50,
        choices=PURPOSE_CHOICES,
        default="PAYMENT_CONFIRMATION"
    )

    expires_at = models.DateTimeField()

    attempt_count = models.IntegerField(
        default=0
    )

    max_attempts = models.IntegerField(
        default=5
    )

    resend_count = models.IntegerField(
        default=0
    )

    last_sent_at = models.DateTimeField(
        auto_now_add=True
    )

    DELIVERY_STATUS_CHOICES = (
        ("PENDING", "Pending"),
        ("SENT", "Sent"),
        ("FAILED", "Failed"),
    )

    delivery_status = models.CharField(
        max_length=20,
        choices=DELIVERY_STATUS_CHOICES,
        default="PENDING"
    )

    verified_at = models.DateTimeField(
        blank=True,
        null=True
    )

    consumed_at = models.DateTimeField(
        blank=True,
        null=True
    )

    is_active = models.BooleanField(
        default=True
    )

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    updated_at = models.DateTimeField(
        auto_now=True
    )

    class Meta:
        indexes = [
            models.Index(fields=["payment", "is_active"]),
            models.Index(fields=["user", "created_at"]),
            models.Index(fields=["expires_at"]),
        ]

    def __str__(self):
        return f"PaymentOTP #{self.id} for Payment #{self.payment_id}"
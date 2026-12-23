from rest_framework import serializers
from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):

    class Meta:
        model = Payment
        fields = "__all__"
        read_only_fields = [
            "user",
            "charging_session",
            "amount",
            "transaction_id",
            "paid_at",
            "payment_status",
            "invoice_number",
            "invoice_file",
            "invoice_generated_at",
            "invoice_email_status",
            "invoice_email_sent_at",
            "invoice_email_attempts",
            "invoice_email_last_attempt_at",
            "invoice_email_error_code",
            "created_at",
        ]
from django.urls import path
from .views import (
    PaymentListCreateView,
    PaymentDetailView,
    pay_now,
    request_otp,
    verify_otp,
    resend_invoice,
    download_invoice,
    regenerate_invoice,
)

urlpatterns = [
    path("", PaymentListCreateView.as_view(), name="payment-list"),
    path("pay/", pay_now, name="pay-now"),
    path("<int:payment_id>/request-otp/", request_otp, name="request-otp"),
    path("<int:payment_id>/verify-otp/", verify_otp, name="verify-otp"),
    path("<int:payment_id>/resend-invoice/", resend_invoice, name="resend-invoice"),
    path("<int:payment_id>/download-invoice/", download_invoice, name="download-invoice"),
    path("<int:payment_id>/invoice/", download_invoice, name="download-invoice-short"),
    path("<int:payment_id>/regenerate-invoice/", regenerate_invoice, name="regenerate-invoice"),
    path("<int:pk>/", PaymentDetailView.as_view(), name="payment-detail"),
]
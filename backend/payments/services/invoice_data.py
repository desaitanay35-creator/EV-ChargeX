from decimal import Decimal
from django.conf import settings
from django.utils import timezone


def build_invoice_data(payment):
    """
    Builds authoritative invoice data dictionary for PDF invoice generation and emailing.
    Strictly uses database-derived records from Payment.user, Payment.charging_session, etc.
    """
    user = payment.user
    session = payment.charging_session
    booking = session.booking if session else None
    vehicle = session.vehicle if session else (booking.vehicle if booking else None)
    charger = session.charger if session else (booking.charger if booking else None)
    station = charger.station if charger else (booking.station if booking else None)
    operator = station.operator if station else None

    # Full Name Logic
    full_name = ""
    if user:
        if user.first_name or user.last_name:
            full_name = f"{user.first_name} {user.last_name}".strip()
        elif user.username:
            full_name = user.username
        else:
            full_name = "Customer"
    else:
        full_name = "Customer"

    # Date formatting
    paid_at_str = payment.paid_at.strftime("%d %b %Y, %I:%M %p") if payment.paid_at else payment.created_at.strftime("%d %b %Y, %I:%M %p")
    start_time_str = session.start_time.strftime("%d %b %Y, %I:%M %p") if session and session.start_time else "N/A"
    end_time_str = session.end_time.strftime("%d %b %Y, %I:%M %p") if session and session.end_time else "In progress"

    # Duration calculation
    duration_minutes = 0
    if session and session.start_time and session.end_time:
        duration_minutes = max(1, int((session.end_time - session.start_time).total_seconds() / 60.0))

    # Cost breakdown reconciliation
    price_per_kwh = charger.price_per_kwh if charger and charger.price_per_kwh is not None else Decimal("0.00")
    energy_kwh = session.energy_consumed_kwh if session and session.energy_consumed_kwh is not None else Decimal("0.00")
    
    # Exact cost component reconciliation: subtotal == total == payment.amount
    amount_val = payment.amount.quantize(Decimal("0.01"))
    energy_charge_val = amount_val

    # Booking type & Trip
    booking_type = "TRIP_BASED" if (booking and booking.trip_id) else "CHARGING_ONLY"
    trip_id = booking.trip_id if (booking and booking.trip_id) else None

    # Operator contact resolution
    operator_name = "Internal operator not assigned"
    operator_full_name = "Not assigned"
    operator_email = "Not available"
    operator_phone = "Not available"
    operator_id = None
    operator_username = None

    if operator:
        operator_full_name = operator.get_full_name() or operator.username
        operator_email = operator.email or "Not available"
        operator_phone = getattr(operator, "phone", "") or "Not available"
        operator_id = operator.id
        operator_username = operator.username

    station_handled_by = station.operator_name if (station and station.operator_name) else "EV-Chargex Managed Network"

    # Full station address
    station_address_full = ""
    if station:
        parts = [p for p in [station.address, station.city, station.state, station.pincode] if p]
        station_address_full = ", ".join(parts) if parts else station.station_name

    invoice_payload = {
        "schema_version": "1.0",
        "invoice": {
            "invoice_number": payment.invoice_number or f"INV-ECX-{timezone.now().year}-{payment.id:04d}",
            "invoice_date": paid_at_str,
            "payment_id": payment.id,
            "payment_status": payment.payment_status,
            "payment_method": payment.payment_method or "UPI",
            "transaction_id": payment.transaction_id or "N/A",
            "amount": f"{amount_val:.2f}",
        },
        "customer": {
            "id": user.id if user else None,
            "username": user.username if user else "",
            "full_name": full_name,
            "email": user.email if user else "",
            "phone": getattr(user, "phone", "") or "Not provided",
            "address": getattr(user, "address", "") or "",
            "city": getattr(user, "city", "") or "",
            "state": getattr(user, "state", "") or "",
            "pincode": getattr(user, "pincode", "") or "",
        },
        "vehicle": {
            "id": vehicle.id if vehicle else None,
            "brand": vehicle.brand if vehicle else "EV",
            "model": vehicle.model if vehicle else "Vehicle",
            "registration_number": vehicle.registration_number if vehicle else "N/A",
            "connector_type": vehicle.connector_type if vehicle else "CCS2",
            "battery_capacity_kwh": f"{vehicle.battery_capacity:.2f}" if vehicle else "40.50",
        },
        "charging_session": {
            "id": session.id if session else None,
            "booking_id": booking.id if booking else None,
            "booking_type": booking_type,
            "trip_id": trip_id,
            "start_time": start_time_str,
            "end_time": end_time_str,
            "duration_minutes": duration_minutes,
            "battery_before": f"{session.battery_before:.2f}" if session and session.battery_before is not None else "0.00",
            "battery_after": f"{session.battery_after:.2f}" if session and session.battery_after is not None else "0.00",
            "energy_kwh": f"{energy_kwh:.2f}",
            "charging_cost": f"{amount_val:.2f}",
            "status": session.session_status if session else "COMPLETED",
        },
        "station": {
            "id": station.id if station else None,
            "name": station.station_name if station else "EV Charging Station",
            "address": station_address_full,
            "city": station.city if station else "",
            "state": station.state if station else "",
            "pincode": station.pincode if station else "",
            "contact_number": station.contact_number if station and station.contact_number else "Not available",
            "email": station.email if station and station.email else "Not available",
            "operator_name": station_handled_by,
        },
        "charger": {
            "id": charger.id if charger else None,
            "name": charger.charger_name if charger else "Charger",
            "number": charger.charger_number if charger else "CHG-01",
            "charger_type": charger.charger_type if charger else "DC",
            "connector_type": charger.connector_type if charger else "CCS2",
            "power_output_kw": f"{charger.power_output_kw:.2f}" if charger and charger.power_output_kw else "60.00",
            "price_per_kwh": f"{price_per_kwh:.2f}",
        },
        "operator": {
            "id": operator_id,
            "username": operator_username,
            "full_name": operator_full_name,
            "email": operator_email,
            "phone": operator_phone,
            "role": "OPERATOR",
            "handled_by": station_handled_by,
        },
        "cost": {
            "energy_kwh": f"{energy_kwh:.2f}",
            "tariff_per_kwh": f"{price_per_kwh:.2f}",
            "energy_charge": f"{energy_charge_val:.2f}",
            "subtotal": f"{amount_val:.2f}",
            "tax": "0.00",
            "total": f"{amount_val:.2f}",
            "currency": "INR",
        },
        "support": {
            "central_support_name": getattr(settings, "EVCHARGEX_SUPPORT_NAME", "EV-Chargex Support Team"),
            "central_support_email": getattr(settings, "EVCHARGEX_SUPPORT_EMAIL", "support@evchargex.com"),
            "central_support_phone": getattr(settings, "EVCHARGEX_SUPPORT_PHONE", "+91 1800-123-4567"),
            "website": getattr(settings, "EVCHARGEX_WEBSITE", "www.evchargex.com"),
        },
    }

    return invoice_payload

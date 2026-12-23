import api from "./api";

const unwrap = (request) => request.then((response) => response.data);

const collection = (path) => ({
  list: (params) => unwrap(api.get(path, { params })),
  create: (payload) => unwrap(api.post(path, payload)),
  update: (id, payload) => unwrap(api.patch(`${path}${id}/`, payload)),
  remove: (id) => unwrap(api.delete(`${path}${id}/`)),
});

const evService = {
  vehicles: collection("/vehicles/"),
  stations: collection("/stations/"),
  chargers: collection("/charging/chargers/"),
  trips: {
    ...collection("/trips/"),
    plan: (payload) => unwrap(api.post("/trips/plan/", payload)),
    get: (id) => unwrap(api.get(`/trips/${id}/`)),
    start: (id, payload) => unwrap(api.post(`/trips/${id}/start/`, payload)),
    end: (id, payload) => unwrap(api.post(`/trips/${id}/end/`, payload)),
    continueToDestination: (id) => unwrap(api.post(`/trips/${id}/continue-to-destination/`)),
  },
  bookings: collection("/bookings/"),
  sessions: collection("/charging/sessions/"),
  payments: collection("/payments/"),
  notifications: collection("/notifications/"),
  favorites: collection("/favorites/"),
  reviews: collection("/reviews/"),
  getCompatibleChargers: (stationId, vehicleId) =>
    unwrap(
      api.get("/charging/compatible/", {
        params: { station_id: stationId, vehicle_id: vehicleId },
      })
    ),

  dashboard: {
    user: () => unwrap(api.get("/dashboard/user/")),
    operator: () => unwrap(api.get("/dashboard/operator/")),
    admin: (range = "6m") => unwrap(api.get("/dashboard/admin/", { params: { range } })),
  },

  reports: {
    user: () => unwrap(api.get("/reports/dashboard/")),
    operator: (range) => unwrap(api.get("/reports/operator-dashboard/", { params: { range } })),
    admin: () => unwrap(api.get("/reports/admin-dashboard/")),
  },

  admin: {
    users: {
      list: (params) => unwrap(api.get("/auth/admin/users/", { params })),
      detail: (id) => unwrap(api.get(`/auth/admin/users/${id}/`)),
      update: (id, payload) => unwrap(api.patch(`/auth/admin/users/${id}/`, payload)),
      block: (id) => unwrap(api.post(`/auth/admin/users/${id}/block/`)),
      unblock: (id) => unblock(api.post(`/auth/admin/users/${id}/unblock/`)),
      changeRole: (id, role) => unwrap(api.post(`/auth/admin/users/${id}/change-role/`, { role })),
    },
    operators: {
      list: (params) => unwrap(api.get("/auth/admin/operators/", { params })),
      create: (payload) => unwrap(api.post("/auth/admin/operators/", payload)),
      detail: (id) => unwrap(api.get(`/auth/admin/operators/${id}/`)),
    },
    stations: {
      assignOperator: (stationId, operatorId) =>
        unwrap(api.post(`/auth/admin/stations/${stationId}/assign-operator/`, { operator_id: operatorId })),
    },
  },

  getProfile: () => unwrap(api.get("/auth/profile/")),
  markAllNotificationsRead: () => unwrap(api.post("/notifications/mark-all-read/")),
  validateBookingQr: (qrCode) =>
    unwrap(api.post("/bookings/validate-qr/", { qr_code: qrCode })),
  startCharging: (bookingId) =>
    unwrap(api.post("/charging/start/", { booking_id: bookingId })),
  getCompletionPreview: (sessionId) =>
    unwrap(api.get(`/charging/sessions/${sessionId}/completion-preview/`)),
  stopCharging: (payload) =>
    unwrap(
      api.post(
        "/charging/stop/",
        typeof payload === "object" ? payload : { session_id: payload }
      )
    ),
  interruptCharging: (payload) =>
    unwrap(api.post("/charging/interrupt/", payload)),
  payNow: (paymentId, paymentMethod) =>
    unwrap(
      api.post("/payments/pay/", {
        payment_id: paymentId,
        payment_method: paymentMethod,
      })
    ),
  requestPaymentOTP: (paymentId, paymentMethod) =>
    unwrap(
      api.post(`/payments/${paymentId}/request-otp/`, {
        payment_method: paymentMethod,
      })
    ),
  verifyPaymentOTP: (paymentId, otp) =>
    unwrap(
      api.post(`/payments/${paymentId}/verify-otp/`, {
        otp: otp,
      })
    ),
  resendInvoiceEmail: (paymentId) =>
    unwrap(api.post(`/payments/${paymentId}/resend-invoice/`)),
  downloadInvoicePdf: (paymentId) =>
    api.get(`/payments/${paymentId}/invoice/`, { responseType: "blob" }),
  predictBattery: (payload) => unwrap(api.post("/ml/battery/", payload)),
  predictWaitTime: (stationId) =>
    unwrap(api.post("/ml/wait-time/", { station_id: stationId })),
  getDemandForecast: (stationId, timeframe = "day") =>
    unwrap(
      api.get("/ml/demand-forecast/", {
        params: { station_id: stationId, timeframe },
      })
    ),
  retrainMLModels: () => unwrap(api.post("/ml/retrain/")),
};

export const toList = (data) => {
  if (Array.isArray(data)) {
    return data;
  }

  return data?.results || [];
};

export default evService;

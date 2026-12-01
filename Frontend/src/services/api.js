/* =================================
   API CONFIGURATION
================================= */

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

if (!API_BASE_URL) {
  throw new Error("VITE_API_BASE_URL is missing from frontend .env");
}

/* =================================
   API ROUTES
================================= */

export const API_ROUTES = {
  AUTH: {
    REGISTER: "/auth/register",
    LOGIN: "/auth/login",
    ME: "/auth/me",
    LOGOUT: "/auth/logout",
  },

  ROOMS: {
    BASE: "/rooms",
  },

  AVAILABILITY: {
    BASE: "/availability",
  },

  BOOKINGS: {
    BASE: "/bookings",
    MY_BOOKINGS: "/bookings/my-bookings",
    HISTORY: "/bookings/history",
    CANCEL: (id) => `/bookings/${encodeURIComponent(id)}/cancel`,
  },

  PAYMENTS: {
    BASE: "/payments",
    CREATE_ORDER: "/payments/create-order",
    VERIFY: "/payments/verify",
  },

  ADD_ONS: {
    BASE: "/add-ons",
  },

  ADMIN: {
    LOGIN: "/admin/login",
    ME: "/admin/me",
    LOGOUT: "/admin/logout",
    ROOMS: "/admin/rooms",
    ROOM_TYPES: "/admin/room-types",
    BOOKINGS: "/admin/bookings",
  },
};

/* =================================
   COMMON API REQUEST
================================= */

export const apiRequest = async (
  endpoint,
  {
    method = "GET",
    body,
    token,
    headers = {},
    credentials = "include",
    signal,
  } = {},
) => {
  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders["Content-Type"] = "application/json";
  }

  // Temporary backward compatibility.
  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    credentials,
    headers: requestHeaders,

    ...(body !== undefined && {
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),

    ...(signal && { signal }),
  });

  const contentType = response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json().catch(() => ({}))
    : {};

  if (!response.ok) {
    const error = new Error(data.message || "Something went wrong");

    error.status = response.status;
    error.data = data;

    throw error;
  }

  return data;
};

/* =================================
   CUSTOMER AUTHENTICATION API
================================= */

export const authApi = {
  register: (customerData) =>
    apiRequest(API_ROUTES.AUTH.REGISTER, {
      method: "POST",
      body: customerData,
    }),

  login: (credentials) =>
    apiRequest(API_ROUTES.AUTH.LOGIN, {
      method: "POST",
      body: credentials,
    }),

  getMe: () => apiRequest(API_ROUTES.AUTH.ME),

  logout: () =>
    apiRequest(API_ROUTES.AUTH.LOGOUT, {
      method: "POST",
    }),
};

/* =================================
   ROOMS API
================================= */

export const roomsApi = {
  getRooms: () => apiRequest(API_ROUTES.ROOMS.BASE),
};

/* =================================
   AVAILABILITY API
================================= */

export const availabilityApi = {
  check: (checkIn, checkOut) =>
    apiRequest(
      `${API_ROUTES.AVAILABILITY.BASE}?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}`,
    ),
};

/* =================================
   BOOKINGS API
================================= */

export const bookingApi = {
  create: (bookingData, token) =>
    apiRequest(API_ROUTES.BOOKINGS.BASE, {
      method: "POST",
      body: bookingData,
      token,
    }),

  getMyBookings: () => apiRequest(API_ROUTES.BOOKINGS.MY_BOOKINGS),

  getBookingHistory: () => apiRequest(API_ROUTES.BOOKINGS.HISTORY),

  cancelBooking: (id, reason = "") =>
    apiRequest(API_ROUTES.BOOKINGS.CANCEL(id), {
      method: "POST",
      body: { reason },
    }),
};

/* =================================
   PAYMENTS API
================================= */

export const paymentsApi = {
  createOrder: (bookingId) =>
    apiRequest(API_ROUTES.PAYMENTS.CREATE_ORDER, {
      method: "POST",
      body: { bookingId },
    }),

  verify: (paymentData) =>
    apiRequest(API_ROUTES.PAYMENTS.VERIFY, {
      method: "POST",
      body: paymentData,
    }),
};

/* =================================
   ADD-ONS API
================================= */

export const addOnsApi = {
  getAddOns: () => apiRequest(API_ROUTES.ADD_ONS.BASE),
};

/* =================================
   ADMIN AUTHENTICATION API
================================= */

export const adminApi = {
  login: (credentials) =>
    apiRequest(API_ROUTES.ADMIN.LOGIN, {
      method: "POST",
      body: credentials,
    }),

  me: () => apiRequest(API_ROUTES.ADMIN.ME),

  logout: () =>
    apiRequest(API_ROUTES.ADMIN.LOGOUT, {
      method: "POST",
    }),

  getRooms: () => apiRequest(API_ROUTES.ADMIN.ROOMS),

  getRoomTypes: () => apiRequest(API_ROUTES.ADMIN.ROOM_TYPES),

  addRoom: (data) =>
    apiRequest(API_ROUTES.ADMIN.ROOMS, {
      method: "POST",
      body: data,
    }),

  updateRoom: (id, data) =>
    apiRequest(`${API_ROUTES.ADMIN.ROOMS}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: data,
    }),

  deleteRoom: (id) =>
    apiRequest(`${API_ROUTES.ADMIN.ROOMS}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  // Booking management
  getBookings: () => apiRequest(API_ROUTES.ADMIN.BOOKINGS),

  getBookingById: (id) =>
    apiRequest(`${API_ROUTES.ADMIN.BOOKINGS}/${encodeURIComponent(id)}`),

  checkInBooking: (id) =>
    apiRequest(
      `${API_ROUTES.ADMIN.BOOKINGS}/${encodeURIComponent(id)}/check-in`,
      { method: "PATCH" },
    ),

  endReservation: (id) =>
    apiRequest(
      `${API_ROUTES.ADMIN.BOOKINGS}/${encodeURIComponent(id)}/end-reservation`,
      { method: "PATCH" },
    ),
};

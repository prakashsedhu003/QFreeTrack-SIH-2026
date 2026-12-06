import { useEffect, useState } from "react";
import "./App.css";

const API = "http://localhost:5000";

const CROPS = [
  {
    name: "Paddy",
    rate: 2096,
    image:
      "https://eu-images.contentstack.com/v3/assets/bltdd43779342bd9107/blt45d6b99f8097b53a/6398a80d963cd32507deaeba/Link_20-_20GreenPaddyRice081817-1540x800_1.jpg?auto=webp&disable=upscale&format=jpg&quality=80&width=1280"
  },
  {
    name: "Wheat",
    rate: 3876,
    image: "https://storage.agravery.com/uploads/.thumbs/1_pixabay/wheat-5567755_1920.jpg"
  },
  {
    name: "Maize",
    rate: 2809,
    image: "https://a.storyblok.com/f/223062/1280x1280/ebd02953c5/angeleen_odmiana-kukurydzy.jpg"
  },
  {
    name: "Bajra",
    rate: 2593,
    image: "https://images.pexels.com/photos/16977456/pexels-photo-16977456.jpeg"
  }
];

const money = (amount) =>
  Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const formatDate = (value) => {
  if (!value) return "-";

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return String(value).slice(0, 10);
  }

  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata"
  });
};

// ==========================================
// OFFICER DASHBOARD
// ==========================================

function OfficerDashboard({ token, officerName, onLogout }) {
  const [date, setDate] = useState("2026-11-05");
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [workingId, setWorkingId] = useState(null);
  const [message, setMessage] = useState("");
  const [forms, setForms] = useState({});

  // LOAD BOOKINGS

  const loadBookings = async (showLoading = true) => {
    if (showLoading) setLoading(true);

    try {
      const response = await fetch(
        `${API}/api/officer/today-bookings?date=${date}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load bookings.");
      }

      setBookings(data.bookings || []);
      return true;
    } catch (error) {
      setMessage(error.message);
      return false;
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, [date, token]);

  // UPDATE FORM

  const updateForm = (bookingId, field, value) => {
    setForms((previous) => ({
      ...previous,
      [bookingId]: {
        ...previous[bookingId],
        [field]: value
      }
    }));
  };

  // POST ACTION

  const postAction = async (url, body = null) => {
    const response = await fetch(`${API}${url}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Operation failed.");
    }

    return data;
  };

  // OFFICER ACTIONS

  const handleAction = async (booking, action) => {
    const id = booking.BOOKING_ID;
    const form = forms[id] || {};

    setWorkingId(id);
    setMessage("");

    try {
      let successMessage = "";

      if (action === "check-in") {
        await postAction(`/api/officer/check-in/${id}`);

        successMessage =
          `Token ${booking.TOKEN_NO} checked in successfully.`;
      }

      if (action === "record") {
        if (
          !form.actualWeight ||
          !Number.isFinite(Number(form.actualWeight)) ||
          Number(form.actualWeight) <= 0
        ) {
          throw new Error("Enter a valid actual crop weight.");
        }

        if (!form.qualityGrade) {
          throw new Error("Select a quality grade.");
        }

        await postAction(
          `/api/officer/record-procurement/${id}`,
          {
            actualWeight: Number(form.actualWeight),
            qualityGrade: form.qualityGrade
          }
        );

        successMessage =
          `Weight and quality saved for ${booking.TOKEN_NO}.`;
      }

      if (action === "complete") {
        await postAction(`/api/officer/complete/${id}`);

        successMessage =
          `Procurement completed for ${booking.TOKEN_NO}.`;
      }

      if (action === "payment") {
        await postAction(`/api/officer/sync-payment/${id}`);

        const payment = await postAction(
          `/api/officer/confirm-payment/${id}`
        );

        successMessage =
          `Simulated payment confirmed: ₹${money(payment.amount)}`;
      }

      await loadBookings(false);
      setMessage(successMessage);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setWorkingId(null);
    }
  };

  const checkedInCount = bookings.filter(
    (b) => b.BOOKING_STATUS === "CHECKED_IN"
  ).length;

  const completedCount = bookings.filter(
    (b) => b.BOOKING_STATUS === "COMPLETED"
  ).length;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">Q</div>
          <div>
            <h2>QFreeTrack</h2>
            <span>Officer Procurement Portal</span>
          </div>
        </div>

        <div className="user-info">
          <div className="avatar">O</div>
          <div>
            <strong>{officerName || "Officer"}</strong>
            <span>Centre Officer</span>
          </div>
          <button onClick={onLogout}>Logout</button>
        </div>
      </header>

      <main className="container">
        <section className="welcome">
          <div>
            <p className="eyebrow">OFFICER PORTAL</p>
            <h1>Procurement Dashboard</h1>
            <p>Manage farmer check-in and crop procurement.</p>
          </div>
          <div className="welcome-icon">🏢</div>
        </section>

        <section className="stats">
          <div className="stat-card">
            <span>📋</span>
            <div>
              <h3>{bookings.length}</h3>
              <p>Total Bookings</p>
            </div>
          </div>

          <div className="stat-card">
            <span>🕒</span>
            <div>
              <h3>{checkedInCount}</h3>
              <p>Checked In</p>
            </div>
          </div>

          <div className="stat-card">
            <span>✅</span>
            <div>
              <h3>{completedCount}</h3>
              <p>Completed</p>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Farmer Bookings</h2>
              <p>View complete farmer details and process procurement.</p>
            </div>
            <span className="heading-icon">🌾</span>
          </div>

          <label>Procurement Date</label>

          <div className="officer-filter">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />

            <button
              className="book-button"
              onClick={() => loadBookings()}
              disabled={loading}
            >
              {loading ? "Loading..." : "Refresh Bookings"}
            </button>
          </div>

          {message && <p className="message">{message}</p>}

          {loading ? (
            <p className="empty">Loading bookings...</p>
          ) : bookings.length === 0 ? (
            <p className="empty">No bookings found for this date.</p>
          ) : (
            <div className="officer-booking-list">
              {bookings.map((booking) => {
                const id = booking.BOOKING_ID;
                const status = booking.BOOKING_STATUS;
                const form = forms[id] || {};
                const busy = workingId === id;

                return (
                  <div className="officer-booking-card" key={id}>
                    <div className="officer-card-header">
                      <div>
                        <span className="history-label">TOKEN NUMBER</span>
                        <h2>{booking.TOKEN_NO}</h2>
                      </div>

                      <span className={`officer-status ${status?.toLowerCase()}`}>
                        {status}
                      </span>
                    </div>

                    {/* FARMER INFORMATION */}

                    <div className="panel-heading">
                      <div>
                        <h3>👨‍🌾 Farmer Information</h3>
                        <p>Registered farmer details</p>
                      </div>
                    </div>

                    <div className="history-details">
                      <p>
                        <span>Farmer Name</span>
                        <strong>{booking.FARMER_NAME || "-"}</strong>
                      </p>

                      <p>
                        <span>Mobile Number</span>
                        <strong>{booking.FARMER_MOBILE || "-"}</strong>
                      </p>

                      <p>
                        <span>Email Address</span>
                        <strong>{booking.FARMER_EMAIL || "-"}</strong>
                      </p>

                      <p>
                        <span>Village</span>
                        <strong>{booking.FARMER_VILLAGE || "-"}</strong>
                      </p>

                      <p>
                        <span>Taluk</span>
                        <strong>{booking.FARMER_TALUK || "-"}</strong>
                      </p>

                      <p>
                        <span>District</span>
                        <strong>{booking.FARMER_DISTRICT || "-"}</strong>
                      </p>
                    </div>

                    {/* BOOKING INFORMATION */}

                    <div className="panel-heading">
                      <div>
                        <h3>📋 Booking Information</h3>
                        <p>Procurement slot and crop details</p>
                      </div>
                    </div>

                    <div className="history-details">
                      <p>
                        <span>Booking ID</span>
                        <strong>{id}</strong>
                      </p>

                      <p>
                        <span>Crop</span>
                        <strong>{booking.CROP_NAME || "-"}</strong>
                      </p>

                      <p>
                        <span>Procurement Centre</span>
                        <strong>{booking.CENTRE_NAME || "-"}</strong>
                      </p>

                      <p>
                        <span>Booking Date</span>
                        <strong>{formatDate(booking.SLOT_DATE) || date}</strong>
                      </p>

                      <p>
                        <span>Time Slot</span>
                        <strong>
                          {booking.START_TIME || "-"} - {booking.END_TIME || "-"}
                        </strong>
                      </p>

                      <p>
                        <span>Booked Quantity</span>
                        <strong>{booking.QUANTITY_QTL} Qtl</strong>
                      </p>

                      <p>
                        <span>Queue Position</span>
                        <strong>{booking.QUEUE_POSITION}</strong>
                      </p>

                      <p>
                        <span>MSP</span>
                        <strong>
                          ₹{Number(booking.MSP || 0).toLocaleString("en-IN")}
                        </strong>
                      </p>

                      <p>
                        <span>Payment Status</span>
                        <strong>{booking.PAYMENT_STATUS || "PENDING"}</strong>
                      </p>
                    </div>

                    {/* CHECK-IN */}

                    {status === "BOOKED" && (
                      <button
                        className="book-button"
                        disabled={busy}
                        onClick={() => handleAction(booking, "check-in")}
                      >
                        {busy ? "Processing..." : "Check In Farmer"}
                      </button>
                    )}

                    {/* RECORD WEIGHT AND QUALITY */}

                    {status === "CHECKED_IN" && (
                      <div className="procurement-form">
                        <h3>Record Crop Procurement</h3>

                        <label>Actual Weight (Quintals)</label>

                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="Enter actual weight"
                          value={form.actualWeight || ""}
                          onChange={(e) =>
                            updateForm(id, "actualWeight", e.target.value)
                          }
                          disabled={booking.ACTUAL_WEIGHT_QTL != null}
                        />

                        <label>Quality Grade</label>

                        <select
                          value={form.qualityGrade || ""}
                          onChange={(e) =>
                            updateForm(id, "qualityGrade", e.target.value)
                          }
                          disabled={Boolean(booking.QUALITY_GRADE)}
                        >
                          <option value="">Select quality</option>
                          <option value="A">Grade A</option>
                          <option value="B">Grade B</option>
                          <option value="C">Grade C</option>
                        </select>

                        {booking.ACTUAL_WEIGHT_QTL != null && (
                          <p>
                            Recorded weight: {booking.ACTUAL_WEIGHT_QTL} Qtl
                            {" · "}
                            Grade: {booking.QUALITY_GRADE}
                          </p>
                        )}

                        <button
                          className="book-button"
                          disabled={busy || booking.ACTUAL_WEIGHT_QTL != null}
                          onClick={() => handleAction(booking, "record")}
                        >
                          {busy ? "Saving..." : "Save Weight & Quality"}
                        </button>

                        {booking.ACTUAL_WEIGHT_QTL != null && (
                          <button
                            className="book-button"
                            disabled={busy}
                            onClick={() => handleAction(booking, "complete")}
                          >
                            {busy ? "Processing..." : "Complete Procurement"}
                          </button>
                        )}
                      </div>
                    )}

                    {/* COMPLETED PROCUREMENT */}

                    {status === "COMPLETED" && (
                      <div className="procurement-summary">
                        <h3>Procurement Completed</h3>

                        <p>
                          Actual Weight:
                          <strong> {booking.ACTUAL_WEIGHT_QTL} Qtl</strong>
                        </p>

                        <p>
                          Quality Grade:
                          <strong> {booking.QUALITY_GRADE}</strong>
                        </p>

                        <p>
                          Calculated Amount:
                          <strong>
                            ₹
                            {money(
                              Number(booking.ACTUAL_WEIGHT_QTL) *
                              Number(booking.MSP)
                            )}
                          </strong>
                        </p>

                        <p>
                          Payment Status:
                          <strong> {booking.PAYMENT_STATUS || "PENDING"}</strong>
                        </p>

                        {booking.PAYMENT_STATUS !== "PAID" && (
                          <button
                            className="book-button"
                            disabled={busy}
                            onClick={() => handleAction(booking, "payment")}
                          >
                            {busy
                              ? "Processing..."
                              : "Sync & Confirm Simulated Payment"}
                          </button>
                        )}

                        {booking.PAYMENT_STATUS === "PAID" && (
                          <p className="message">
                            Payment successfully confirmed.
                          </p>
                        )}

                        <small>
                          Demo only: this confirms a simulated payment,
                          not a real bank or UPI transaction.
                        </small>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <footer>
          QFreeTrack © 2026 · Smart Procurement Tracking System
        </footer>
      </main>
    </div>
  );
}

// ==========================================
// MAIN APP
// ==========================================

function App() {
  // AUTHENTICATION

  const [token, setToken] = useState(
    () => sessionStorage.getItem("qf_token") || ""
  );

  const [userRole, setUserRole] = useState(
    () => sessionStorage.getItem("qf_role") || ""
  );

  const [farmer, setFarmer] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("qf_farmer") || "null");
    } catch {
      return null;
    }
  });

  const [email, setEmail] = useState("testuser123@gmail.com");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginMessage, setLoginMessage] = useState("");

  // FARMER DETAILS

  const [mobile, setMobile] = useState("");
  const [district, setDistrict] = useState("");
  const [taluk, setTaluk] = useState("");

  // BOOKING DETAILS

  const [bookingHistory, setBookingHistory] = useState([]);
  const [centres, setCentres] = useState([]);
  const [slots, setSlots] = useState([]);

  const [selectedCentre, setSelectedCentre] = useState("");
  const [selectedCrop, setSelectedCrop] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("");

  const getTodayDate = () => {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const [date, setDate] = useState(getTodayDate());
  const [quantity, setQuantity] = useState("10");

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const selectedCropDetails = CROPS.find(
    (crop) => crop.name === selectedCrop
  );

  const estimatedCost =
    selectedCropDetails && Number(quantity) > 0
      ? selectedCropDetails.rate * Number(quantity)
      : 0;

  // LOGIN

  const handleLogin = async (e) => {
    e.preventDefault();

    setLoginLoading(true);
    setLoginMessage("");

    try {
      const response = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed");
      }

      const role = data.role || data.user?.role || "";

      const farmerData = {
        ...(data.farmer || {}),
        name: data.user?.name || "Farmer",
        email: data.user?.email || email
      };

      sessionStorage.setItem("qf_token", data.token);
      sessionStorage.setItem("qf_farmer", JSON.stringify(farmerData));
      sessionStorage.setItem("qf_role", role);

      setToken(data.token);
      setFarmer(farmerData);
      setUserRole(role);

      setMobile(
        data.farmer?.MOBILE_NUMBER ||
        data.farmer?.MOBILE ||
        data.farmer?.mobile ||
        ""
      );

      setDistrict(
        data.farmer?.DISTRICT ||
        data.farmer?.district ||
        ""
      );

      setTaluk(
        data.farmer?.TALUK ||
        data.farmer?.taluk ||
        ""
      );

      setPassword("");
      setLoginMessage("Login successful!");
    } catch (error) {
      setLoginMessage(error.message);
    } finally {
      setLoginLoading(false);
    }
  };

  // LOGOUT

  const handleLogout = () => {
    sessionStorage.removeItem("qf_token");
    sessionStorage.removeItem("qf_farmer");
    sessionStorage.removeItem("qf_role");

    setUserRole("");
    setToken("");
    setFarmer(null);
    setBookingHistory([]);
    setBooking(null);
    setPassword("");
    setMessage("");
    setSelectedCrop("");
    setSelectedSlot("");
    setMobile("");
    setDistrict("");
    setTaluk("");
    setCentres([]);
    setSlots([]);
  };

  // LOAD BOOKING HISTORY

  const loadBookingHistory = async (authToken = token) => {
    if (!authToken) return;

    try {
      const response = await fetch(
        `${API}/api/bookings/my-bookings`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`
          }
        }
      );

      const data = await response.json();

      if (response.status === 401) {
        handleLogout();
        return;
      }

      if (!response.ok) {
        throw new Error(data.message || "Unable to load booking history");
      }

      setBookingHistory(data.bookings || []);
    } catch (error) {
      console.error("Booking history error:", error);
    }
  };

  useEffect(() => {
    if (token && userRole === "FARMER") {
      loadBookingHistory(token);
    }
  }, [token, userRole]);

  // LOAD CENTRES

  useEffect(() => {
    if (!token || userRole !== "FARMER") return;

    fetch(`${API}/api/centres`)
      .then((res) => res.json())
      .then((data) => {
        setCentres(data.centres || []);
      })
      .catch(() => {
        setMessage("Unable to load procurement centres.");
      });
  }, [token, userRole]);

  // LOAD SLOTS

  useEffect(() => {
    if (!token || userRole !== "FARMER" || !date) return;

    const params = new URLSearchParams({ date });

    if (selectedCentre) {
      params.append("centreId", selectedCentre);
    }

    fetch(`${API}/api/slots?${params}`)
      .then((res) => res.json())
      .then((data) => {
        setSlots(data.slots || []);
        setSelectedSlot("");
      })
      .catch(() => {
        setMessage("Unable to load available slots.");
      });
  }, [date, selectedCentre, token, userRole]);

  // FILTER AVAILABLE SLOTS BY CROP
  // FULLY BOOKED SLOTS ARE HIDDEN

  const cropSlots = slots.filter((slot) => {
    const matchesCrop =
      !selectedCrop ||
      slot.CROP_NAME?.toLowerCase() === selectedCrop.toLowerCase();

    const availableCapacity = Number(slot.AVAILABLE_CAPACITY || 0);

    return matchesCrop && availableCapacity > 0;
  });

  const chosenSlot = cropSlots.find(
    (slot) => String(slot.SLOT_ID) === selectedSlot
  );

  // CREATE BOOKING

  const handleBooking = async () => {
    if (!token) {
      setMessage("Please login before booking.");
      return;
    }

    if (!mobile || !/^\d{10}$/.test(mobile)) {
      setMessage("Please enter a valid 10-digit mobile number.");
      return;
    }

    if (!district.trim() || !taluk.trim()) {
      setMessage("Please enter your district and taluk.");
      return;
    }

    if (!selectedCrop) {
      setMessage("Please select a crop type.");
      return;
    }

    if (!selectedSlot) {
      setMessage("Please select an available time slot.");
      return;
    }

    if (!chosenSlot || Number(chosenSlot.AVAILABLE_CAPACITY) <= 0) {
      setMessage("This slot is already full. Please select another slot.");
      setSelectedSlot("");
      return;
    }

    if (!quantity || !Number.isFinite(Number(quantity)) || Number(quantity) <= 0) {
      setMessage("Please enter a valid quantity.");
      return;
    }

    if (
      chosenSlot.CROP_NAME?.toLowerCase() !== selectedCrop.toLowerCase()
    ) {
      setMessage("The selected slot does not match your selected crop.");
      return;
    }

    setLoading(true);
    setMessage("");
    setBooking(null);

    try {
      const response = await fetch(`${API}/api/bookings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          slotId: Number(selectedSlot),
          quantityQtl: Number(quantity),

          // UPDATED: SAVE FARMER DETAILS IN DATABASE
          mobile,
          district: district.trim(),
          taluk: taluk.trim()
        })
      });

      const data = await response.json();

      if (response.status === 401) {
        handleLogout();
        throw new Error("Session expired. Please login again.");
      }

      if (!response.ok) {
        throw new Error(data.message || "Booking failed");
      }

      setBooking(data.booking);
      setMessage(data.message || "Booking successful!");

      // REFRESH BOOKING HISTORY

      await loadBookingHistory(token);

      // REFRESH SLOT CAPACITY

      const params = new URLSearchParams({ date });

      if (selectedCentre) {
        params.append("centreId", selectedCentre);
      }

      const refreshed = await fetch(`${API}/api/slots?${params}`);
      const refreshedData = await refreshed.json();

      setSlots(refreshedData.slots || []);
      setSelectedSlot("");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // LOGIN SCREEN
  // ==========================================

  if (!token) {
    return (
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <div className="brand-icon">Q</div>
            <div>
              <h2>QFreeTrack</h2>
              <span>Smart Procurement Platform</span>
            </div>
          </div>
        </header>

        <main className="container">
          <section className="panel login-panel">
            <div className="panel-heading">
              <div>
                <h2>Login</h2>
                <p>Login to access your procurement dashboard.</p>
              </div>
              <span className="heading-icon">🌾</span>
            </div>

            <form onSubmit={handleLogin}>
              <label>Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                required
              />

              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />

              <button
                type="submit"
                className="book-button"
                disabled={loginLoading}
              >
                {loginLoading ? "Logging in..." : "Login"}
              </button>

              {loginMessage && (
                <p className="message">{loginMessage}</p>
              )}
            </form>
          </section>
        </main>

        <footer>
          QFreeTrack © 2026 · Smart Procurement Tracking System
        </footer>
      </div>
    );
  }

  // ==========================================
  // OFFICER DASHBOARD
  // ==========================================

  if (userRole === "OFFICER") {
    return (
      <OfficerDashboard
        token={token}
        officerName={farmer?.name}
        onLogout={handleLogout}
      />
    );
  }

  // ==========================================
  // FARMER DASHBOARD
  // ==========================================

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">Q</div>
          <div>
            <h2>QFreeTrack</h2>
            <span>Smart Procurement Platform</span>
          </div>
        </div>

        <div className="user-info">
          <div className="avatar">
            {farmer?.name?.charAt(0) || "F"}
          </div>

          <div>
            <strong>{farmer?.name || "Farmer"}</strong>
            <span>Farmer</span>
          </div>

          <button type="button" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="container">
        <section className="welcome">
          <div>
            <p className="eyebrow">FARMER PORTAL</p>
            <h1>Welcome back, {farmer?.name || "Farmer"}!</h1>
            <p>Book your procurement slot and track your crop delivery.</p>
          </div>
          <div className="welcome-icon">🌾</div>
        </section>

        <section className="stats">
          <div className="stat-card">
            <span>🏢</span>
            <div>
              <h3>{centres.length}</h3>
              <p>Procurement Centres</p>
            </div>
          </div>

          <div className="stat-card">
            <span>🕒</span>
            <div>
              <h3>{cropSlots.length}</h3>
              <p>Available Crop Slots</p>
            </div>
          </div>

          <div className="stat-card">
            <span>📋</span>
            <div>
              <h3>{bookingHistory.length}</h3>
              <p>Total Bookings</p>
            </div>
          </div>
        </section>

        <section className="content-grid">
          {/* FARMER PROCUREMENT FORM */}

          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Farmer Procurement Booking</h2>
                <p>Enter your details and book your crop delivery slot.</p>
              </div>
              <span className="heading-icon">🌾</span>
            </div>

            <h3>1. Farmer Details</h3>

            <label>Farmer Name</label>
            <input
              type="text"
              value={farmer?.name || ""}
              readOnly
            />

            <label>Email Address</label>
            <input
              type="email"
              value={farmer?.email || email}
              readOnly
            />

            <label>Mobile Number</label>
            <input
              type="tel"
              placeholder="Enter 10-digit mobile number"
              maxLength="10"
              value={mobile}
              onChange={(e) =>
                setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))
              }
            />

            <label>District</label>
            <input
              type="text"
              placeholder="Enter your district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
            />

            <label>Taluk</label>
            <input
              type="text"
              placeholder="Enter your taluk"
              value={taluk}
              onChange={(e) => setTaluk(e.target.value)}
            />

            <hr />

            <h3>2. Procurement Details</h3>

            <label>Choose Procurement Centre</label>

            <select
              value={selectedCentre}
              onChange={(e) => {
                setSelectedCentre(e.target.value);
                setSelectedSlot("");
              }}
            >
              <option value="">Select Procurement Centre</option>

              {centres.map((centre) => (
                <option
                  key={centre.CENTRE_ID}
                  value={centre.CENTRE_ID}
                >
                  {centre.CENTRE_NAME}
                </option>
              ))}
            </select>

            <h3>3. Select Crop Type</h3>

            <div className="crop-selection-grid">
              {CROPS.map((crop) => (
                <button
                  type="button"
                  key={crop.name}
                  className={`crop-card ${
                    selectedCrop === crop.name ? "selected" : ""
                  }`}
                  onClick={() => {
                    setSelectedCrop(crop.name);
                    setSelectedSlot("");
                  }}
                >
                  <img src={crop.image} alt={crop.name} />
                  <strong>{crop.name}</strong>
                  <span>
                    ₹{crop.rate.toLocaleString("en-IN")} / quintal
                  </span>
                </button>
              ))}
            </div>

            <label>Procurement Date</label>

   <input
  type="date"
  value={date}
  min={getTodayDate()}
  onChange={(e) => {
    setDate(e.target.value);
    setSelectedSlot("");
    setMessage("");
  }}
/>

<p className="selected-date">
  Selected Date: <strong>{date.split("-").reverse().join("/")}</strong>
</p>
        

            <label>Choose Available Time</label>

            {!selectedCrop ? (
              <p className="empty">
                Select a crop to view its available slots.
              </p>
            ) : cropSlots.length === 0 ? (
              <p className="empty">
                No available slots for this crop and date.
              </p>
            ) : (
              <div className="slot-list">
                {cropSlots.map((slot) => (
                  <button
                    type="button"
                    key={slot.SLOT_ID}
                    className={`slot-option ${
                      selectedSlot === String(slot.SLOT_ID)
                        ? "selected"
                        : ""
                    }`}
                    onClick={() => setSelectedSlot(String(slot.SLOT_ID))}
                  >
                    <div>
                      <strong>
                        {slot.START_TIME} – {slot.END_TIME}
                      </strong>
                      <span>{slot.CENTRE_NAME}</span>
                    </div>

                    <span className="available">
                      {slot.AVAILABLE_CAPACITY} left
                    </span>
                  </button>
                ))}
              </div>
            )}

            <label>Quantity (Quintals)</label>

            <input
              type="number"
              min="0.01"
              step="0.01"
              placeholder="Enter quantity"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />

            {/* COST ESTIMATE */}

            <div className="estimate">
              <span>Selected Crop Rate</span>

              <strong>
                {selectedCropDetails
                  ? `₹${selectedCropDetails.rate.toLocaleString("en-IN")} / Qtl`
                  : "Select a crop"}
              </strong>

              <span>Estimated Total Cost</span>

              <strong className="estimated-total">
                ₹{money(estimatedCost)}
              </strong>

              <small>
                Estimated cost = Crop rate × Quantity
              </small>

              <small>
                Final amount depends on the actual accepted crop weight.
              </small>
            </div>

            <button
              className="book-button"
              onClick={handleBooking}
              disabled={
                loading ||
                !selectedCrop ||
                !selectedSlot ||
                !chosenSlot ||
                Number(chosenSlot?.AVAILABLE_CAPACITY || 0) <= 0 ||
                Number(quantity) <= 0 ||
                mobile.length !== 10 ||
                !district.trim() ||
                !taluk.trim()
              }
            >
              {loading ? "Booking..." : "Confirm Procurement Booking"}
            </button>

            {message && <p className="message">{message}</p>}
          </div>

          {/* BOOKING CONFIRMATION */}

          <div className="panel booking-panel">
            <div className="panel-heading">
              <div>
                <h2>Booking Confirmation</h2>
                <p>Your latest booking details appear here.</p>
              </div>
              <span className="heading-icon">🎫</span>
            </div>

            {booking ? (
              <div className="confirmation">
                <div className="success-icon">✓</div>

                <h3>Booking Successful!</h3>
                <p>Your procurement slot has been reserved.</p>

                <div className="token">
                  <span>YOUR TOKEN NUMBER</span>
                  <strong>{booking.tokenNo}</strong>
                </div>

                <div className="detail-row">
                  <span>Booking ID</span>
                  <strong>{booking.bookingId}</strong>
                </div>

                <div className="detail-row">
                  <span>Queue Position</span>
                  <strong>{booking.queuePosition}</strong>
                </div>

                <div className="detail-row">
                  <span>Quantity</span>
                  <strong>{booking.quantityQtl} Qtl</strong>
                </div>

                <div className="detail-row">
                  <span>Estimated Payment</span>
                  <strong>₹{money(booking.estimatedAmount)}</strong>
                </div>

                <div className="detail-row">
                  <span>Payment Status</span>
                  <strong className="pending">
                    {booking.paymentStatus}
                  </strong>
                </div>
              </div>
            ) : (
              <div className="empty-booking">
                <div>📄</div>
                <h3>No new booking yet</h3>
                <p>
                  Choose an available slot to receive your token number.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* BOOKING HISTORY */}

        <section className="panel history-panel">
          <div className="panel-heading">
            <div>
              <h2>My Booking History</h2>
              <p>View all your previous procurement bookings.</p>
            </div>
            <span className="heading-icon">📋</span>
          </div>

          {bookingHistory.length === 0 ? (
            <p className="empty">No booking history available.</p>
          ) : (
            <div className="history-list">
              {bookingHistory.map((item) => (
                <div className="history-card" key={item.BOOKING_ID}>
                  <div className="history-top">
                    <div>
                      <span className="history-label">TOKEN NUMBER</span>
                      <h3>{item.TOKEN_NO}</h3>
                    </div>

                    <span className="status-booked">
                      {item.BOOKING_STATUS}
                    </span>
                  </div>

                  <div className="history-details">
                    <p>
                      <span>Centre</span>
                      <strong>{item.CENTRE_NAME}</strong>
                    </p>

                    <p>
                      <span>Crop</span>
                      <strong>{item.CROP_NAME}</strong>
                    </p>

                    <p>
                      <span>Date</span>
                      <strong>{formatDate(item.SLOT_DATE)}</strong>
                    </p>

                    <p>
                      <span>Time</span>
                      <strong>
                        {item.START_TIME} - {item.END_TIME}
                      </strong>
                    </p>

                    <p>
                      <span>Quantity</span>
                      <strong>{item.QUANTITY_QTL} Qtl</strong>
                    </p>

                    <p>
                      <span>Queue Position</span>
                      <strong>{item.QUEUE_POSITION}</strong>
                    </p>

                    <p>
                      <span>Estimated Amount</span>
                      <strong>₹{money(item.AMOUNT)}</strong>
                    </p>

                    <p>
                      <span>Payment Status</span>
                      <strong className="pending">
                        {item.PAYMENT_STATUS || "PENDING"}
                      </strong>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer>
          QFreeTrack © 2026 · Smart Procurement Tracking System
        </footer>
      </main>
    </div>
  );
}

export default App;
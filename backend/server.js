
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB } = require("./config/db");

// Import API routes
const officerRoutes = require("./routes/officer");
const authRoutes = require("./routes/auth");
const centreRoutes = require("./routes/centres");
const slotRoutes = require("./routes/slots");
const bookingRoutes = require("./routes/bookings");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Home API
app.get("/", (req, res) => {
    res.json({
        message: "Welcome to QFreeTrack API!",
        status: "Running"
    });
});

// Register API routes
app.use("/api/officer", officerRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/centres", centreRoutes);
app.use("/api/slots", slotRoutes);
app.use("/api/bookings", bookingRoutes);

// Start server
async function startServer() {
    try {
        const pool = await connectDB();

        app.locals.pool = pool;

        app.listen(process.env.PORT || 5000, () => {
            console.log("QFreeTrack Server running on port 5000");
        });

    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
}

startServer();

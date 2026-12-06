
const express = require("express");
const oracledb = require("oracledb");

const authMiddleware = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/authMiddleware");

const router = express.Router();


// ==========================================
// GET: PROCUREMENT BOOKINGS BY DATE
// URL: GET /api/officer/today-bookings
// Access: OFFICER only
// ==========================================

router.get(
    "/today-bookings",
    authMiddleware,
    authorizeRoles("OFFICER"),
    async (req, res) => {

        let connection;

        try {
            const bookingDate = req.query.date || null;

            // Validate date format
            if (
                bookingDate &&
                !/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Date must be in YYYY-MM-DD format"
                });
            }

            // Validate calendar date
            if (bookingDate) {
                const [year, month, day] =
                    bookingDate.split("-").map(Number);

                const parsedDate =
                    new Date(Date.UTC(year, month - 1, day));

                if (
                    parsedDate.getUTCFullYear() !== year ||
                    parsedDate.getUTCMonth() !== month - 1 ||
                    parsedDate.getUTCDate() !== day
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid calendar date"
                    });
                }
            }

            connection = await req.app.locals.pool.getConnection();

            // Retrieve complete farmer and booking details
            const result = await connection.execute(
                `SELECT
                    B.BOOKING_ID,
                    B.FARMER_ID,
                    B.TOKEN_NO,
                    B.STATUS AS BOOKING_STATUS,
                    B.QUEUE_POSITION,
                    B.QUANTITY_QTL,
                    B.ACTUAL_WEIGHT_QTL,
                    B.QUALITY_GRADE,
                    B.CHECKED_IN_AT,
                    B.COMPLETED_AT,

                    U.NAME AS FARMER_NAME,
                    U.EMAIL AS FARMER_EMAIL,

                    F.MOBILE_NUMBER AS FARMER_MOBILE,
                    F.VILLAGE AS FARMER_VILLAGE,
                    F.TALUK AS FARMER_TALUK,
                    F.DISTRICT AS FARMER_DISTRICT,

                    C.CENTRE_NAME,

                    CR.CROP_NAME,
                    CR.MSP,

                    S.SLOT_DATE,
                    S.START_TIME,
                    S.END_TIME,

                    P.AMOUNT AS PAYMENT_AMOUNT,
                    P.PAYMENT_MODE,
                    P.PAYMENT_STATUS,
                    P.PAID_AT

                FROM BOOKINGS B

                JOIN FARMERS F
                    ON B.FARMER_ID = F.FARMER_ID

                JOIN USERS U
                    ON F.USER_ID = U.USER_ID

                JOIN SLOTS S
                    ON B.SLOT_ID = S.SLOT_ID

                JOIN CENTRES C
                    ON S.CENTRE_ID = C.CENTRE_ID

                JOIN CROPS CR
                    ON S.CROP_ID = CR.CROP_ID

                LEFT JOIN PAYMENTS P
                    ON B.BOOKING_ID = P.BOOKING_ID

                WHERE S.SLOT_DATE >= NVL(
                    TO_DATE(:bookingDate, 'YYYY-MM-DD'),
                    TRUNC(SYSDATE)
                )

                AND S.SLOT_DATE < NVL(
                    TO_DATE(:bookingDate, 'YYYY-MM-DD'),
                    TRUNC(SYSDATE)
                ) + 1

                ORDER BY
                    S.START_TIME,
                    B.QUEUE_POSITION`,

                { bookingDate },

                {
                    outFormat: oracledb.OUT_FORMAT_OBJECT
                }
            );

            return res.json({
                success: true,
                date: bookingDate || "TODAY",
                count: result.rows.length,
                bookings: result.rows
            });

        } catch (error) {

            console.error("Officer Today Bookings Error:", error);

            return res.status(500).json({
                success: false,
                message: "Unable to retrieve procurement bookings"
            });

        } finally {

            if (connection) {
                await connection.close();
            }

        }
    }
);


// ==========================================
// POST: FARMER CHECK-IN
// URL: POST /api/officer/check-in/:bookingId
// ==========================================

router.post(
    "/check-in/:bookingId",
    authMiddleware,
    authorizeRoles("OFFICER"),
    async (req, res) => {

        let connection;

        try {
            const bookingId = Number(req.params.bookingId);

            if (!Number.isInteger(bookingId) || bookingId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Valid booking ID is required"
                });
            }

            connection = await req.app.locals.pool.getConnection();

            const bookingResult = await connection.execute(
                `SELECT BOOKING_ID, TOKEN_NO, STATUS
                 FROM BOOKINGS
                 WHERE BOOKING_ID = :bookingId
                 FOR UPDATE`,
                { bookingId },
                {
                    outFormat: oracledb.OUT_FORMAT_OBJECT
                }
            );

            if (bookingResult.rows.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "Booking not found"
                });
            }

            const booking = bookingResult.rows[0];

            if (booking.STATUS !== "BOOKED") {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: `Cannot check in booking with status ${booking.STATUS}`
                });
            }

            await connection.execute(
                `UPDATE BOOKINGS
                 SET STATUS = 'CHECKED_IN',
                     CHECKED_IN_AT = SYSTIMESTAMP
                 WHERE BOOKING_ID = :bookingId`,
                { bookingId }
            );

            await connection.commit();

            return res.json({
                success: true,
                message: "Farmer checked in successfully",
                bookingId: booking.BOOKING_ID,
                tokenNo: booking.TOKEN_NO,
                status: "CHECKED_IN"
            });

        } catch (error) {

            if (connection) {
                await connection.rollback();
            }

            console.error("Farmer Check-in Error:", error);

            return res.status(500).json({
                success: false,
                message: "Unable to check in farmer"
            });

        } finally {
            if (connection) {
                await connection.close();
            }
        }
    }
);


// ==========================================
// POST: RECORD PROCUREMENT WEIGHT AND QUALITY
// URL: POST /api/officer/record-procurement/:bookingId
// ==========================================

router.post(
    "/record-procurement/:bookingId",
    authMiddleware,
    authorizeRoles("OFFICER"),
    async (req, res) => {

        let connection;

        try {
            const bookingId = Number(req.params.bookingId);
            const { actualWeight, qualityGrade } = req.body;

            if (!Number.isInteger(bookingId) || bookingId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid booking ID."
                });
            }

            if (
                actualWeight === undefined ||
                !Number.isFinite(Number(actualWeight)) ||
                Number(actualWeight) <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Enter a valid actual weight."
                });
            }

            const allowedGrades = ["A", "B", "C"];

            if (!allowedGrades.includes(qualityGrade)) {
                return res.status(400).json({
                    success: false,
                    message: "Quality grade must be A, B, or C."
                });
            }

            connection = await req.app.locals.pool.getConnection();

            const result = await connection.execute(
                `SELECT STATUS
                 FROM BOOKINGS
                 WHERE BOOKING_ID = :bookingId
                 FOR UPDATE`,
                { bookingId }
            );

            if (result.rows.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "Booking not found."
                });
            }

            if (result.rows[0][0] !== "CHECKED_IN") {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Farmer must be checked in before recording procurement."
                });
            }

            await connection.execute(
                `UPDATE BOOKINGS
                 SET ACTUAL_WEIGHT_QTL = :actualWeight,
                     QUALITY_GRADE = :qualityGrade
                 WHERE BOOKING_ID = :bookingId`,
                {
                    actualWeight: Number(actualWeight),
                    qualityGrade,
                    bookingId
                }
            );

            await connection.commit();

            return res.json({
                success: true,
                message: "Crop weight and quality recorded successfully.",
                bookingId,
                actualWeight: Number(actualWeight),
                qualityGrade,
                status: "CHECKED_IN"
            });

        } catch (error) {

            if (connection) {
                await connection.rollback();
            }

            console.error("Procurement recording error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to record procurement details."
            });

        } finally {
            if (connection) {
                await connection.close();
            }
        }
    }
);


// ==========================================
// POST: COMPLETE PROCUREMENT
// URL: POST /api/officer/complete/:bookingId
// ==========================================

router.post(
    "/complete/:bookingId",
    authMiddleware,
    authorizeRoles("OFFICER"),
    async (req, res) => {

        let connection;

        try {
            const bookingId = Number(req.params.bookingId);

            if (!Number.isInteger(bookingId) || bookingId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid booking ID."
                });
            }

            connection = await req.app.locals.pool.getConnection();

            const result = await connection.execute(
                `SELECT
                    B.STATUS,
                    B.ACTUAL_WEIGHT_QTL,
                    B.QUALITY_GRADE,
                    CR.MSP

                 FROM BOOKINGS B

                 JOIN SLOTS S
                    ON B.SLOT_ID = S.SLOT_ID

                 JOIN CROPS CR
                    ON S.CROP_ID = CR.CROP_ID

                 WHERE B.BOOKING_ID = :bookingId

                 FOR UPDATE OF B.STATUS`,
                { bookingId }
            );

            if (result.rows.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "Booking not found."
                });
            }

            const [status, actualWeight, qualityGrade, msp] =
                result.rows[0];

            if (status !== "CHECKED_IN") {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Booking must be checked in before completion."
                });
            }

            if (actualWeight === null || !qualityGrade) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Record crop weight and quality first."
                });
            }

            const finalAmount =
                Number(actualWeight) * Number(msp);

            await connection.execute(
                `UPDATE BOOKINGS
                 SET STATUS = 'COMPLETED',
                     COMPLETED_AT = SYSTIMESTAMP
                 WHERE BOOKING_ID = :bookingId`,
                { bookingId }
            );

            await connection.commit();

            return res.json({
                success: true,
                message: "Procurement completed successfully.",
                bookingId,
                actualWeight: Number(actualWeight),
                qualityGrade,
                msp: Number(msp),
                finalAmount: Number(finalAmount),
                status: "COMPLETED"
            });

        } catch (error) {

            if (connection) {
                await connection.rollback();
            }

            console.error("Completion error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to complete procurement."
            });

        } finally {
            if (connection) {
                await connection.close();
            }
        }
    }
);


// ==========================================
// POST: SYNCHRONIZE PAYMENT
// URL: POST /api/officer/sync-payment/:bookingId
// ==========================================

router.post(
    "/sync-payment/:bookingId",
    authMiddleware,
    authorizeRoles("OFFICER"),
    async (req, res) => {

        let connection;

        try {
            const bookingId = Number(req.params.bookingId);

            if (!Number.isInteger(bookingId) || bookingId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid booking ID."
                });
            }

            connection = await req.app.locals.pool.getConnection();

            const result = await connection.execute(
                `SELECT
                    B.STATUS,
                    B.ACTUAL_WEIGHT_QTL,
                    CR.MSP

                 FROM BOOKINGS B

                 JOIN SLOTS S
                    ON B.SLOT_ID = S.SLOT_ID

                 JOIN CROPS CR
                    ON S.CROP_ID = CR.CROP_ID

                 WHERE B.BOOKING_ID = :bookingId

                 FOR UPDATE OF B.STATUS`,
                { bookingId }
            );

            if (result.rows.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "Booking not found."
                });
            }

            const [status, actualWeight, msp] = result.rows[0];

            if (status !== "COMPLETED") {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Complete procurement before syncing payment."
                });
            }

            if (actualWeight === null) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Actual crop weight is missing."
                });
            }

            const finalAmount =
                Number(actualWeight) * Number(msp);

            const paymentResult = await connection.execute(
                `UPDATE PAYMENTS
                 SET AMOUNT = :finalAmount
                 WHERE BOOKING_ID = :bookingId`,
                {
                    finalAmount,
                    bookingId
                }
            );

            if (paymentResult.rowsAffected === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "Payment record not found."
                });
            }

            await connection.commit();

            return res.json({
                success: true,
                message: "Payment amount synchronized successfully.",
                bookingId,
                amount: finalAmount,
                paymentStatus: "PENDING"
            });

        } catch (error) {

            if (connection) {
                await connection.rollback();
            }

            console.error("Payment synchronization error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to synchronize payment."
            });

        } finally {
            if (connection) {
                await connection.close();
            }
        }
    }
);


// ==========================================
// POST: CONFIRM SIMULATED PAYMENT
// URL: POST /api/officer/confirm-payment/:bookingId
// ==========================================

router.post(
    "/confirm-payment/:bookingId",
    authMiddleware,
    authorizeRoles("OFFICER"),
    async (req, res) => {

        let connection;

        try {
            const bookingId = Number(req.params.bookingId);

            if (!Number.isInteger(bookingId) || bookingId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid booking ID."
                });
            }

            connection = await req.app.locals.pool.getConnection();

            const result = await connection.execute(
                `SELECT
                    B.STATUS,
                    P.PAYMENT_ID,
                    P.PAYMENT_STATUS,
                    P.PAYMENT_MODE,
                    P.AMOUNT

                 FROM BOOKINGS B

                 JOIN PAYMENTS P
                    ON B.BOOKING_ID = P.BOOKING_ID

                 WHERE B.BOOKING_ID = :bookingId

                 FOR UPDATE OF P.PAYMENT_STATUS`,
                { bookingId }
            );

            if (result.rows.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "Booking or payment record not found."
                });
            }

            const [
                bookingStatus,
                paymentId,
                paymentStatus,
                paymentMode,
                amount
            ] = result.rows[0];

            if (bookingStatus !== "COMPLETED") {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Complete procurement before confirming payment."
                });
            }

            if (paymentMode !== "SIMULATION") {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "This endpoint supports simulated payments only."
                });
            }

            if (paymentStatus !== "PENDING") {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Payment is not in PENDING status."
                });
            }

            await connection.execute(
                `UPDATE PAYMENTS
                 SET PAYMENT_STATUS = 'PAID',
                     PAID_AT = SYSTIMESTAMP
                 WHERE PAYMENT_ID = :paymentId`,
                { paymentId }
            );

            await connection.commit();

            return res.json({
                success: true,
                message: "Simulated payment confirmed successfully.",
                bookingId,
                amount: Number(amount),
                paymentMode,
                paymentStatus: "PAID"
            });

        } catch (error) {

            if (connection) {
                await connection.rollback();
            }

            console.error("Payment confirmation error:", error);

            return res.status(500).json({
                success: false,
                message: "Failed to confirm payment."
            });

        } finally {
            if (connection) {
                await connection.close();
            }
        }
    }
);


// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;

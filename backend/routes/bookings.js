
const authMiddleware = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/authMiddleware");
const express = require("express");
const oracledb = require("oracledb");

const router = express.Router();

// ==========================================
// 1. GET: FARMER BOOKING HISTORY
// URL: GET /api/bookings/my-bookings
// ==========================================

router.get(
  "/my-bookings",
  authMiddleware,
  authorizeRoles("FARMER"),
  async (req, res) => {
    let connection;

    try {
      const farmerId = Number(req.user.farmerId);

      if (!Number.isInteger(farmerId) || farmerId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Valid farmerId is required"
        });
      }

      connection = await req.app.locals.pool.getConnection();

      const result = await connection.execute(
        `SELECT
            B.BOOKING_ID,
            B.FARMER_ID,
            B.TOKEN_NO,
            B.STATUS AS BOOKING_STATUS,
            B.QUEUE_POSITION,
            B.QUANTITY_QTL,
            B.CREATED_AT,
            C.CENTRE_NAME,
            CR.CROP_NAME,
            CR.MSP,
            S.SLOT_DATE,
            S.START_TIME,
            S.END_TIME,
            P.AMOUNT,
            P.PAYMENT_MODE,
            P.PAYMENT_STATUS
         FROM BOOKINGS B
         JOIN SLOTS S
            ON B.SLOT_ID = S.SLOT_ID
         JOIN CENTRES C
            ON S.CENTRE_ID = C.CENTRE_ID
         JOIN CROPS CR
            ON S.CROP_ID = CR.CROP_ID
         LEFT JOIN PAYMENTS P
            ON B.BOOKING_ID = P.BOOKING_ID
         WHERE B.FARMER_ID = :farmerId
         ORDER BY B.CREATED_AT DESC`,
        { farmerId },
        {
          outFormat: oracledb.OUT_FORMAT_OBJECT
        }
      );

      res.json({
        success: true,
        count: result.rows.length,
        bookings: result.rows
      });

    } catch (error) {
      console.error("Booking History API Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to retrieve booking history"
      });

    } finally {
      if (connection) {
        await connection.close();
      }
    }
  }
);


// ==========================================
// 2. POST: CREATE NEW SLOT BOOKING
// URL: POST /api/bookings
// ==========================================

router.post(
  "/",
  authMiddleware,
  authorizeRoles("FARMER"),
  async (req, res) => {
    let connection;

    try {
      const { slotId, quantityQtl, mobile, district, taluk } = req.body;

      const farmer = Number(req.user.farmerId);
      const slot = Number(slotId);
      const quantity = Number(quantityQtl);

      // VALIDATE INPUT

      if (
        !Number.isInteger(farmer) || farmer <= 0 ||
        !Number.isInteger(slot) || slot <= 0 ||
        !Number.isFinite(quantity) || quantity <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Valid farmerId, slotId and quantityQtl are required"
        });
      }

      const farmerMobile = String(mobile || "").trim();
      const farmerDistrict = String(district || "").trim();
      const farmerTaluk = String(taluk || "").trim();

      if (!/^[0-9]{10}$/.test(farmerMobile)) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid 10-digit mobile number"
        });
      }

      if (!farmerDistrict || !farmerTaluk) {
        return res.status(400).json({
          success: false,
          message: "District and taluk are required"
        });
      }

      connection = await req.app.locals.pool.getConnection();

      // ==========================================
      // CHECK FARMER
      // ==========================================

      const farmerResult = await connection.execute(
        `SELECT FARMER_ID
         FROM FARMERS
         WHERE FARMER_ID = :farmerId`,
        { farmerId: farmer },
        {
          outFormat: oracledb.OUT_FORMAT_OBJECT
        }
      );

      if (farmerResult.rows.length === 0) {
        await connection.rollback();

        return res.status(404).json({
          success: false,
          message: "Farmer not found"
        });
      }

      // ==========================================
      // SAVE FARMER DETAILS
      // ==========================================

      await connection.execute(
        `UPDATE FARMERS
         SET MOBILE_NUMBER = :mobile,
             DISTRICT = :district,
             TALUK = :taluk
         WHERE FARMER_ID = :farmerId`,
        {
          mobile: farmerMobile,
          district: farmerDistrict,
          taluk: farmerTaluk,
          farmerId: farmer
        }
      );

      // ==========================================
      // LOCK SLOT AND CHECK CAPACITY
      // Prevent simultaneous overbooking.
      // ==========================================

      const slotResult = await connection.execute(
        `SELECT
            S.CAPACITY,
            S.BOOKED_COUNT,
            C.STATUS,
            CR.MSP,
            S.SLOT_DATE,
            S.START_TIME,
            S.END_TIME,
            C.CENTRE_NAME,
            CR.CROP_NAME
         FROM SLOTS S
         JOIN CENTRES C
            ON S.CENTRE_ID = C.CENTRE_ID
         JOIN CROPS CR
            ON S.CROP_ID = CR.CROP_ID
         WHERE S.SLOT_ID = :slotId
         FOR UPDATE OF S.BOOKED_COUNT`,
        { slotId: slot },
        {
          outFormat: oracledb.OUT_FORMAT_OBJECT
        }
      );

      if (slotResult.rows.length === 0) {
        await connection.rollback();

        return res.status(404).json({
          success: false,
          message: "Slot not found"
        });
      }

      const selectedSlot = slotResult.rows[0];

      if (selectedSlot.STATUS !== "ACTIVE") {
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message: "Procurement centre is not active"
        });
      }

      const availableCapacity =
        Number(selectedSlot.CAPACITY) -
        Number(selectedSlot.BOOKED_COUNT);

      if (availableCapacity <= 0) {
        await connection.rollback();

        return res.status(409).json({
          success: false,
          message: "Sorry, this slot is already full. Please select another slot."
        });
      }

      // ==========================================
      // CALCULATE QUEUE POSITION
      // ==========================================

      const queueResult = await connection.execute(
        `SELECT NVL(MAX(QUEUE_POSITION), 0) + 1 AS NEXT_POSITION
         FROM BOOKINGS
         WHERE SLOT_ID = :slotId`,
        { slotId: slot },
        {
          outFormat: oracledb.OUT_FORMAT_OBJECT
        }
      );

      const queuePosition =
        Number(queueResult.rows[0].NEXT_POSITION);

      // ==========================================
      // INSERT BOOKING
      // ==========================================

      const bookingResult = await connection.execute(
        `INSERT INTO BOOKINGS
         (
            FARMER_ID,
            SLOT_ID,
            QUANTITY_QTL,
            TOKEN_NO,
            STATUS,
            QUEUE_POSITION,
            CREATED_AT
         )
         VALUES
         (
            :farmerId,
            :slotId,
            :quantityQtl,
            'PENDING',
            'BOOKED',
            :queuePosition,
            SYSTIMESTAMP
         )
         RETURNING BOOKING_ID INTO :bookingId`,
        {
          farmerId: farmer,
          slotId: slot,
          quantityQtl: quantity,
          queuePosition: queuePosition,
          bookingId: {
            type: oracledb.NUMBER,
            dir: oracledb.BIND_OUT
          }
        }
      );

      const bookingId = bookingResult.outBinds.bookingId[0];

      // ==========================================
      // GENERATE TOKEN NUMBER
      // ==========================================

      const tokenNo =
        `QF-${String(bookingId).padStart(4, "0")}`;

      await connection.execute(
        `UPDATE BOOKINGS
         SET TOKEN_NO = :tokenNo
         WHERE BOOKING_ID = :bookingId`,
        {
          tokenNo,
          bookingId
        }
      );

      // ==========================================
      // UPDATE SLOT CAPACITY
      // ==========================================

      await connection.execute(
        `UPDATE SLOTS
         SET BOOKED_COUNT = BOOKED_COUNT + 1
         WHERE SLOT_ID = :slotId`,
        { slotId: slot }
      );

      // ==========================================
      // CALCULATE ESTIMATED AMOUNT
      // ==========================================

      const amount =
        quantity * Number(selectedSlot.MSP);

      // ==========================================
      // CREATE PENDING PAYMENT
      // ==========================================

      await connection.execute(
        `INSERT INTO PAYMENTS
         (
            BOOKING_ID,
            AMOUNT,
            PAYMENT_MODE,
            PAYMENT_STATUS
         )
         VALUES
         (
            :bookingId,
            :amount,
            'SIMULATION',
            'PENDING'
         )`,
        {
          bookingId,
          amount
        }
      );

      // ==========================================
      // COMMIT ALL CHANGES
      // ==========================================

      await connection.commit();

      res.status(201).json({
        success: true,
        message: "Slot booked successfully",

        booking: {
          bookingId,
          tokenNo,
          farmerId: farmer,
          slotId: slot,
          quantityQtl: quantity,
          queuePosition,
          msp: Number(selectedSlot.MSP),
          estimatedAmount: amount,
          paymentStatus: "PENDING",
          bookingStatus: "BOOKED",
          centreName: selectedSlot.CENTRE_NAME,
          cropName: selectedSlot.CROP_NAME,
          slotDate: selectedSlot.SLOT_DATE,
          startTime: selectedSlot.START_TIME,
          endTime: selectedSlot.END_TIME
        }
      });

    } catch (error) {
      if (connection) {
        await connection.rollback();
      }

      console.error("Booking API Error:", error);

      res.status(500).json({
        success: false,
        message: "Unable to complete booking",
        error: process.env.NODE_ENV === "development"
          ? error.message
          : undefined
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


const express = require("express");
const oracledb = require("oracledb");

const router = express.Router();

// GET AVAILABLE CROP SLOTS
router.get("/", async (req, res) => {
    let connection;

    try {
        const { centreId, cropId, date } = req.query;

        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.status(400).json({
                success: false,
                message: "Valid date is required (YYYY-MM-DD)"
            });
        }

        let sql = `
            SELECT
                S.SLOT_ID,
                C.CENTRE_ID,
                C.CENTRE_NAME,
                CR.CROP_ID,
                CR.CROP_NAME,
                CR.MSP,
                S.SLOT_DATE,
                S.START_TIME,
                S.END_TIME,
                S.CAPACITY,
                S.BOOKED_COUNT,
                (S.CAPACITY - S.BOOKED_COUNT) AS AVAILABLE_CAPACITY
            FROM SLOTS S
            JOIN CENTRES C ON S.CENTRE_ID = C.CENTRE_ID
            JOIN CROPS CR ON S.CROP_ID = CR.CROP_ID
            WHERE S.SLOT_DATE >= TO_DATE(:slotDate, 'YYYY-MM-DD')
              AND S.SLOT_DATE < TO_DATE(:slotDate, 'YYYY-MM-DD') + 1
              AND S.CAPACITY > S.BOOKED_COUNT
              AND C.STATUS = 'ACTIVE'
        `;

        const binds = { slotDate: date };

        if (centreId) {
            sql += " AND C.CENTRE_ID = :centreId";
            binds.centreId = Number(centreId);
        }

        if (cropId) {
            sql += " AND CR.CROP_ID = :cropId";
            binds.cropId = Number(cropId);
        }

        sql += " ORDER BY S.START_TIME";

        connection = await req.app.locals.pool.getConnection();

        const result = await connection.execute(
            sql,
            binds,
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        res.json({
            success: true,
            count: result.rows.length,
            slots: result.rows
        });

    } catch (error) {
        console.error("Slots API Error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve available slots"
        });

    } finally {
        if (connection) {
            await connection.close();
        }
    }
});

module.exports = router;

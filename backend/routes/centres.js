
const express = require("express");
const oracledb = require("oracledb");

const router = express.Router();

router.get("/", async (req, res) => {
    let connection;

    try {
        connection = await req.app.locals.pool.getConnection();

        const result = await connection.execute(
            `SELECT CENTRE_ID, CENTRE_NAME, DISTRICT,
                    DAILY_CAPACITY, STATUS
             FROM CENTRES
             ORDER BY CENTRE_NAME`,
            [],
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        res.json({
            success: true,
            count: result.rows.length,
            centres: result.rows
        });

    } catch (error) {
        console.error("Centre API Error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve centres"
        });

    } finally {
        if (connection) {
            await connection.close();
        }
    }
});

module.exports = router;

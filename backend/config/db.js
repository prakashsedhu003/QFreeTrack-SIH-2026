const oracledb = require("oracledb");
require("dotenv").config();

async function connectDB() {
    try {
        const pool = await oracledb.createPool({
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            connectString: process.env.DB_CONNECT_STRING,
            poolMin: 1,
            poolMax: 5,
            poolIncrement: 1
        });

        console.log("Oracle Database Connected Successfully!");

        // Test database connection
        const connection = await pool.getConnection();

        const result = await connection.execute(
            "SELECT USER, SYS_CONTEXT('USERENV', 'SERVICE_NAME') AS SERVICE FROM DUAL"
        );

        console.log("Database User:", result.rows[0][0]);
        console.log("Service Name:", result.rows[0][1]);

        await connection.close();

        return pool;

    } catch (error) {
        console.error("Oracle Connection Failed:", error);
        throw error;
    }
}

module.exports = { connectDB };
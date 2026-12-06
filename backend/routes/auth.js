
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const oracledb = require("oracledb");

const router = express.Router();

router.post("/login", async (req, res) => {
    let connection;

    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is missing from .env");
        }

        connection = await req.app.locals.pool.getConnection();

        const result = await connection.execute(
            `SELECT
                U.USER_ID,
                U.NAME,
                U.EMAIL,
                U.PASSWORD,
                U.ROLE,
                F.FARMER_ID,
                F.VILLAGE,
                F.DISTRICT
             FROM USERS U
             LEFT JOIN FARMERS F
                ON U.USER_ID = F.USER_ID
             WHERE LOWER(U.EMAIL) = LOWER(:email)`,
            { email },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const user = result.rows[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.PASSWORD
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const role = user.ROLE;

        if (!role || (role === "FARMER" && !user.FARMER_ID)) {
            return res.status(403).json({
                success: false,
                message: "User role or profile is not configured"
            });
        }

        const token = jwt.sign(
            {
                userId: user.USER_ID,
                farmerId: user.FARMER_ID || null,
                email: user.EMAIL,
                role: role
            },
            process.env.JWT_SECRET,
            { expiresIn: "1h" }
        );

        const userDetails = {
            userId: user.USER_ID,
            name: user.NAME,
            email: user.EMAIL,
            role: role
        };

        const farmerDetails = user.FARMER_ID ? {
            userId: user.USER_ID,
            farmerId: user.FARMER_ID,
            name: user.NAME,
            email: user.EMAIL,
            village: user.VILLAGE,
            district: user.DISTRICT,
            role: role
        } : null;

        return res.json({
            success: true,
            message: "Login successful",
            token,
            user: userDetails,
            farmer: farmerDetails,
            role: role
        });

    } catch (error) {
        console.error("Login Error:", error);

        return res.status(500).json({
            success: false,
            message: "Login failed. Please try again."
        });

    } finally {
        if (connection) {
            await connection.close();
        }
    }
});

module.exports = router;

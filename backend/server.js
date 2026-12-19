
const express = require("express");
const cors = require("cors");
require("dotenv").config();
const db = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const bankingRoutes = require("./routes/bankingRoutes");
const operationsRoutes = require("./routes/operationsRoutes");
const employeeRoutes = require("./routes/employeeRoutes");

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/banking", bankingRoutes);
app.use("/api/ops-console", operationsRoutes);
app.use("/api/employee", employeeRoutes);

// Test route
app.get("/", (req, res) => {
    res.send("Express server is running!");
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

app.get("/db-test", async (req, res) => {
    try {
        const [result] = await db.query("SELECT 1 AS test");

        res.json({
            message: "Railway MySQL connected successfully!",
            result
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({
            message: "Database connection failed"
        });
    }
});

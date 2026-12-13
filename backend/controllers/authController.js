const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/db");
const authQueries = require("../queries/authQueries");

function createToken(user) {
    return jwt.sign(
        {
            userId: user.user_id,
            name: user.name,
            email: user.email,
            role: user.role
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "1h" }
    );
}

async function signup(req, res) {
    const { name, fatherName, email, phoneNumber, password, gender } = req.body || {};

    if (
        typeof name !== "string" ||
        typeof fatherName !== "string" ||
        typeof email !== "string" ||
        typeof phoneNumber !== "string" ||
        typeof password !== "string" ||
        typeof gender !== "string" ||
        !name.trim() ||
        !fatherName.trim() ||
        !email.trim() ||
        !phoneNumber.trim() ||
        !password ||
        !gender.trim()
    ) {
        return res.status(400).json({
            message: "Name, father's name, email, phone number, password and gender are required"
        });
    }

    if (password.length < 8) {
        return res.status(400).json({
            message: "Password must be at least 8 characters long"
        });
    }

    let connection;
    let transactionStarted = false;
    try {
        const normalizedName = name.trim();
        const normalizedFatherName = fatherName.trim();
        const normalizedEmail = email.trim().toLowerCase();
        const normalizedPhoneNumber = phoneNumber.trim().replace(/[\s().-]/g, "");
        if (!/^\+?\d{7,15}$/.test(normalizedPhoneNumber)) {
            return res.status(400).json({
                message: "Enter a valid phone number with 7 to 15 digits."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);
        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;
        const [userResult] = await authQueries.createUser(
            connection,
            normalizedName,
            normalizedFatherName,
            normalizedEmail,
            normalizedPhoneNumber,
            passwordHash,
            gender
        );
        const [customerResult] = await authQueries.createCustomer(
            connection,
            userResult.insertId
        );
        await authQueries.createAccount(
            connection,
            customerResult.insertId,
            normalizedPhoneNumber
        );

        const user = {
            user_id: userResult.insertId,
            name: normalizedName,
            father_name: normalizedFatherName,
            email: normalizedEmail,
            phone_number: normalizedPhoneNumber,
            gender,
            role: "user"
        };
        const token = createToken(user);
        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            message: "Account created successfully",
            token,
            user: {
                userId: user.user_id,
                name: user.name,
                fatherName: user.father_name,
                email: user.email,
                phoneNumber: user.phone_number,
                gender: user.gender,
                role: user.role
            }
        });
    } catch (error) {
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Signup rollback failed:", rollbackError.message);
            }
        }
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: String(error.message).includes("phone")
                    || String(error.message).includes("account_number")
                    ? "This phone number is already registered."
                    : "An account with this email already exists"
            });
        }
        console.error("Signup failed:", error.message);
        return res.status(500).json({ message: "Unable to create account" });
    } finally {
        if (connection) {
            connection.release();
        }
    }
}

async function login(req, res) {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
    }

    try {
        const [users] = await authQueries.getUserByEmail(
            String(email).trim().toLowerCase()
        );
        const user = users[0];

        if (
            !user ||
            user.status !== "ACTIVE" ||
            !(await bcrypt.compare(password, user.password_hash))
        ) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        return res.json({
            token: createToken(user),
            user: {
                userId: user.user_id,
                name: user.name,
                fatherName: user.father_name,
                email: user.email,
                gender: user.gender,
                role: user.role
            }
        });
    } catch (error) {
        console.error("Login failed:", error.message);
        return res.status(500).json({ message: "Unable to log in" });
    }
}

function getCurrentUser(req, res) {
    return res.json({ user: req.user });
}

module.exports = {
    signup,
    login,
    getCurrentUser
};

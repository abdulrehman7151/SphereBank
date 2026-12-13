const db = require("../config/db");

const authQueries = {
    createUser: (connection, name, fatherName, email, phoneNumber, passwordHash, gender) =>
        connection.query(
            `INSERT INTO users
             (name, father_name, email, phone_number, password_hash, gender)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [name, fatherName, email, phoneNumber, passwordHash, gender]
        ),

    createCustomer: (connection, userId) =>
        connection.query(
            `INSERT INTO customers (user_id, kyc_status)
             VALUES (?, 'PENDING')`,
            [userId]
        ),

    createAccount: (connection, customerId, accountNumber) =>
        connection.query(
            `INSERT INTO accounts
             (account_number, customer_id, currency, current_balance, status, opened_at)
             VALUES (?, ?, 'PKR', 0.00, 'ACTIVE', CURRENT_TIMESTAMP)`,
            [accountNumber, customerId]
        ),

    getUserByEmail: (email) =>
        db.query(
            `SELECT user_id, name, father_name, email, password_hash,
                    gender, role, status
             FROM users
             WHERE email = ?`,
            [email]
        )
};

module.exports = authQueries;

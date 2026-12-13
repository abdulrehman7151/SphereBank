const db = require("../config/db");

const authQueries = {
    createUser: (connection, name, fatherName, email, phoneNumber, passwordHash, gender) =>
        connection.query(
            `INSERT INTO users
             (name, father_name, email, phone_number, password_hash, gender)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [name, fatherName, email, phoneNumber, passwordHash, gender]
        ),

    createAccount: (connection, userId, accountNumber) =>
        connection.query(
            `INSERT INTO accounts
             (account_number, user_id, currency, current_balance, status, opened_at)
             VALUES (?, ?, 'PKR', 0.00, 'ACTIVE', CURRENT_TIMESTAMP)`,
            [accountNumber, userId]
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

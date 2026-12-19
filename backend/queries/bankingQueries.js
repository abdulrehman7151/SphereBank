const { accountNumberCandidates } = require("../utils/phoneNumbers");

const activityQuery = `SELECT te.entry_id AS entryId,
                              tx.reference_number AS referenceNumber,
                              tx.transaction_type AS transactionType,
                              tx.status,
                              tx.created_at AS createdAt,
                              te.entry_type AS entryType,
                              COALESCE(te.amount, tx.total_amount) AS amount,
                              tx.currency,
                              counterparty.name AS counterpartyName
                       FROM transaction_entries te
                       JOIN accounts a ON a.account_id = te.account_id
                       JOIN transactions tx
                         ON tx.transaction_id = te.transaction_id
                       LEFT JOIN transaction_entries other_entry
                         ON other_entry.transaction_id = te.transaction_id
                        AND other_entry.entry_id <> te.entry_id
                       LEFT JOIN accounts other_account
                         ON other_account.account_id = other_entry.account_id
                       LEFT JOIN users counterparty
                         ON counterparty.user_id = other_account.user_id
                       WHERE a.user_id = ?`;
const activityOrder = "ORDER BY tx.created_at DESC, te.entry_id DESC";
const activityPeriodFilters = {
    daily: "tx.created_at >= CURRENT_DATE AND tx.created_at < CURRENT_DATE + INTERVAL 1 DAY",
    monthly: "tx.created_at >= DATE_FORMAT(CURRENT_DATE, '%Y-%m-01') AND tx.created_at < DATE_ADD(LAST_DAY(CURRENT_DATE), INTERVAL 1 DAY)",
    yearly: "tx.created_at >= MAKEDATE(YEAR(CURRENT_DATE), 1) AND tx.created_at < MAKEDATE(YEAR(CURRENT_DATE) + 1, 1)"
};

const bankingQueries = {
    getMyAccount:
        `SELECT u.user_id AS userId,
                u.name,
                u.father_name AS fatherName,
                u.email,
                u.phone_number AS phoneNumber,
                u.gender,
                u.role,
                u.status AS userStatus,
                u.created_at AS userCreatedAt,
                u.kyc_status AS kycStatus,
                a.account_id AS accountId,
                a.account_number AS accountNumber,
                a.currency,
                a.current_balance AS balance,
                a.status AS accountStatus,
                a.opened_at AS openedAt,
                b.branch_code AS branchCode,
                b.branch_name AS branchName,
                b.address AS branchAddress
         FROM users u
         LEFT JOIN accounts a ON a.user_id = u.user_id
         LEFT JOIN branches b ON b.branch_id = a.branch_id
         WHERE u.user_id = ?
         ORDER BY a.account_id
         LIMIT 2`,

    getRecentActivity: (executor, userId) =>
        executor.query(
            `${activityQuery}
             ${activityOrder}
             LIMIT 8`,
            [userId]
        ),

    getTransactionHistory: (executor, userId, period) => {
        const periodFilter = activityPeriodFilters[period];
        if (!periodFilter) throw new Error("Unsupported transaction history period.");

        return executor.query(
            `${activityQuery}
             AND ${periodFilter}
             ${activityOrder}`,
            [userId]
        );
    },

    getBeneficiaries: (executor, userId) =>
        executor.query(
            `SELECT b.beneficiary_id AS beneficiaryId,
                    a.account_number AS accountNumber,
                    COALESCE(NULLIF(b.nickname, ''), u.name) AS name,
                    u.name AS accountHolderName
             FROM beneficiaries b
             JOIN accounts a ON a.account_id = b.beneficiary_account_id
             JOIN users u ON u.user_id = a.user_id
             WHERE b.user_id = ?
               AND UPPER(a.status) = 'ACTIVE'
               AND UPPER(u.status) = 'ACTIVE'
             ORDER BY b.created_at DESC, b.beneficiary_id DESC`,
            [userId]
        ),

    saveBeneficiary: (connection, userId, accountId, nickname = null) =>
        connection.query(
            `INSERT INTO beneficiaries
             (user_id, beneficiary_account_id, nickname, created_at)
             VALUES (?, ?, ?, CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE
                beneficiary_id = LAST_INSERT_ID(beneficiary_id),
                nickname = COALESCE(VALUES(nickname), nickname)`,
            [userId, accountId, nickname]
        ),

    getActiveAccountForUser: (executor, userId) =>
        executor.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status,
                    u.user_id AS userId,
                    u.name AS accountHolder,
                    u.status AS userStatus
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             WHERE a.user_id = ?
               AND UPPER(a.status) = 'ACTIVE'
               AND UPPER(u.status) = 'ACTIVE'
             ORDER BY a.account_id
             LIMIT 2`,
            [userId]
        ),

    getRecipientByAccountNumber: (executor, accountNumber) => {
        const candidates = accountNumberCandidates(accountNumber);
        return executor.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status,
                    u.user_id AS userId,
                    u.name AS accountHolder,
                    u.status AS userStatus
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             WHERE a.account_number IN (${candidates.map(() => "?").join(", ")})
             ORDER BY a.account_id
             LIMIT 2`,
            candidates
        );
    },

    lockTransferAccounts: (connection, accountIds) =>
        connection.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status,
                    a.user_id AS userId,
                    u.name AS accountHolder,
                    u.status AS userStatus
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             WHERE a.account_id IN (?, ?)
             ORDER BY a.account_id
             FOR UPDATE`,
            accountIds
        ),

    updateBalance: (connection, accountId, amount, direction) => {
        const operator = direction === "debit" ? "-" : "+";
        const condition = direction === "debit"
            ? " AND current_balance >= ?"
            : "";
        const values = direction === "debit"
            ? [amount, accountId, amount]
            : [amount, accountId];

        return connection.query(
            `UPDATE accounts
             SET current_balance = current_balance ${operator} ?
             WHERE account_id = ?${condition}`,
            values
        );
    },

    createTransaction: (connection, transaction) =>
        connection.query(
            `INSERT INTO transactions
             (reference_number, transaction_type, total_amount, currency,
              status, initiated_by_user, created_at)
             VALUES (?, 'TRANSFER', ?, ?, 'COMPLETED', ?, CURRENT_TIMESTAMP)`,
            [
                transaction.referenceNumber,
                transaction.amount,
                transaction.currency,
                transaction.userId
            ]
        ),

    getTransactionCreatedAt: (connection, transactionId) =>
        connection.query(
            `SELECT created_at AS createdAt
             FROM transactions
             WHERE transaction_id = ?`,
            [transactionId]
        ),

    createEntry: (connection, entry) =>
        connection.query(
            `INSERT INTO transaction_entries
             (transaction_id, account_id, entry_type, amount, balance_after)
             VALUES (?, ?, ?, ?, ?)`,
            [
                entry.transactionId,
                entry.accountId,
                entry.entryType,
                entry.amount,
                entry.balanceAfter
            ]
        )
};

module.exports = bankingQueries;

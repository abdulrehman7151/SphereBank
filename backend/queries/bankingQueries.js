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
                at.type_name AS accountType,
                b.branch_code AS branchCode,
                b.branch_name AS branchName,
                b.address AS branchAddress
         FROM users u
         LEFT JOIN accounts a ON a.user_id = u.user_id
         LEFT JOIN account_types at ON at.account_type_id = a.account_type_id
         LEFT JOIN branches b ON b.branch_id = a.branch_id
         WHERE u.user_id = ?
         ORDER BY a.account_id
         LIMIT 2`,

    getRecentActivity: (executor, userId) =>
        executor.query(
            `SELECT te.entry_id AS entryId,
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
             WHERE a.user_id = ?
             ORDER BY tx.created_at DESC, te.entry_id DESC
             LIMIT 8`,
            [userId]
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
                    u.status AS userStatus,
                    at.type_name AS accountType
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             LEFT JOIN account_types at ON at.account_type_id = a.account_type_id
             WHERE a.user_id = ?
               AND UPPER(a.status) = 'ACTIVE'
               AND UPPER(u.status) = 'ACTIVE'
             ORDER BY a.account_id
             LIMIT 2`,
            [userId]
        ),

    getRecipientByAccountNumber: (executor, accountNumber) =>
        executor.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status,
                    u.user_id AS userId,
                    u.name AS accountHolder,
                    u.status AS userStatus,
                    at.type_name AS accountType
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             LEFT JOIN account_types at ON at.account_type_id = a.account_type_id
             WHERE a.account_number = ?
             LIMIT 1`,
            [accountNumber]
        ),

    lockTransferAccounts: (connection, accountIds) =>
        connection.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status,
                    a.user_id AS userId,
                    u.name AS accountHolder,
                    u.status AS userStatus,
                    at.type_name AS accountType
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             LEFT JOIN account_types at ON at.account_type_id = a.account_type_id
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

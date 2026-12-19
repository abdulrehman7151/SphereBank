function pagination(filters) {
    return [filters.pageSize, (filters.page - 1) * filters.pageSize];
}

function addDateFilters(conditions, values, column, filters) {
    if (filters.dateFrom) {
        conditions.push(`${column} >= ?`);
        values.push(filters.dateFrom);
    }
    if (filters.dateTo) {
        conditions.push(`${column} < DATE_ADD(?, INTERVAL 1 DAY)`);
        values.push(filters.dateTo);
    }
}

function userFilter(filters) {
    const conditions = ["LOWER(u.role) = 'user'"];
    const values = [];
    if (filters.search) {
        const search = `%${filters.search}%`;
        conditions.push(
            "(LOWER(u.name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR CAST(u.user_id AS CHAR) LIKE ?)"
        );
        values.push(search, search, search);
    }
    addDateFilters(conditions, values, "u.created_at", filters);
    if (filters.accountStatus === "NO_ACCOUNT") {
        conditions.push("NOT EXISTS (SELECT 1 FROM accounts ax WHERE ax.user_id = u.user_id)");
    } else if (filters.accountStatus === "UNKNOWN") {
        conditions.push("EXISTS (SELECT 1 FROM accounts ax WHERE ax.user_id = u.user_id AND ax.status IS NULL)");
    } else if (filters.accountStatus !== "ALL") {
        conditions.push(
            "EXISTS (SELECT 1 FROM accounts ax WHERE ax.user_id = u.user_id AND UPPER(ax.status) = ?)"
        );
        values.push(filters.accountStatus);
    }
    return { sql: conditions.join(" AND "), values };
}

function transactionFilter(filters, userId = null, accountId = null) {
    const conditions = ["1 = 1"];
    const values = [];
    if (userId !== null) {
        conditions.push("a.user_id = ?");
        values.push(userId);
    }
    if (accountId !== null) {
        conditions.push("a.account_id = ?");
        values.push(accountId);
    }
    if (filters.status && filters.status !== "ALL") {
        conditions.push("UPPER(tx.status) = ?");
        values.push(filters.status);
    }
    if (filters.type && filters.type !== "ALL") {
        conditions.push("UPPER(tx.transaction_type) = ?");
        values.push(filters.type);
    }
    if (filters.search) {
        const search = `%${filters.search}%`;
        conditions.push("(tx.reference_number LIKE ? OR CAST(tx.transaction_id AS CHAR) LIKE ?)");
        values.push(search, search);
    }
    addDateFilters(conditions, values, "tx.created_at", filters);
    return { sql: conditions.join(" AND "), values };
}

const transactionSummary = `SELECT tx.transaction_id AS transactionId,
                                   tx.reference_number AS referenceNumber,
                                   tx.transaction_type AS transactionType,
                                   tx.total_amount AS amount,
                                   tx.currency,
                                   tx.status,
                                   tx.created_at AS createdAt,
                                   tx.initiated_by_user AS initiatedByUserId,
                                   (SELECT a.account_id
                                    FROM transaction_entries e
                                    JOIN accounts a ON a.account_id = e.account_id
                                    WHERE e.transaction_id = tx.transaction_id
                                      AND UPPER(e.entry_type) = 'DEBIT'
                                    ORDER BY e.entry_id
                                    LIMIT 1) AS sourceAccountId,
                                   (SELECT a.account_number
                                    FROM transaction_entries e
                                    JOIN accounts a ON a.account_id = e.account_id
                                    WHERE e.transaction_id = tx.transaction_id
                                      AND UPPER(e.entry_type) = 'DEBIT'
                                    ORDER BY e.entry_id
                                    LIMIT 1) AS sourceAccountNumber,
                                   (SELECT u.name
                                    FROM transaction_entries e
                                    JOIN accounts a ON a.account_id = e.account_id
                                    JOIN users u ON u.user_id = a.user_id
                                    WHERE e.transaction_id = tx.transaction_id
                                      AND UPPER(e.entry_type) = 'DEBIT'
                                    ORDER BY e.entry_id
                                    LIMIT 1) AS senderName,
                                   (SELECT a.account_id
                                    FROM transaction_entries e
                                    JOIN accounts a ON a.account_id = e.account_id
                                    WHERE e.transaction_id = tx.transaction_id
                                      AND UPPER(e.entry_type) = 'CREDIT'
                                    ORDER BY e.entry_id
                                    LIMIT 1) AS destinationAccountId,
                                   (SELECT a.account_number
                                    FROM transaction_entries e
                                    JOIN accounts a ON a.account_id = e.account_id
                                    WHERE e.transaction_id = tx.transaction_id
                                      AND UPPER(e.entry_type) = 'CREDIT'
                                    ORDER BY e.entry_id
                                    LIMIT 1) AS destinationAccountNumber,
                                   (SELECT u.name
                                    FROM transaction_entries e
                                    JOIN accounts a ON a.account_id = e.account_id
                                    JOIN users u ON u.user_id = a.user_id
                                    WHERE e.transaction_id = tx.transaction_id
                                      AND UPPER(e.entry_type) = 'CREDIT'
                                    ORDER BY e.entry_id
                                    LIMIT 1) AS receiverName
                            FROM transactions tx`;

const employeeQueries = {
    getDashboardStats: (executor) =>
        executor.query(
            `SELECT
                (SELECT COUNT(*) FROM users WHERE LOWER(role) = 'user') AS totalUsers,
                (SELECT COUNT(*) FROM accounts WHERE UPPER(status) = 'ACTIVE') AS activeAccounts,
                (SELECT COUNT(*) FROM accounts WHERE UPPER(status) = 'FROZEN') AS frozenAccounts,
                (SELECT COUNT(*) FROM transactions) AS totalTransactions,
                (SELECT COUNT(*) FROM transactions WHERE UPPER(status) = 'COMPLETED') AS successfulTransactions,
                (SELECT COUNT(*) FROM transactions WHERE UPPER(status) = 'PENDING') AS pendingTransactions,
                (SELECT COUNT(*) FROM transactions WHERE UPPER(status) = 'FAILED') AS failedTransactions,
                (SELECT COALESCE(SUM(total_amount), 0) FROM transactions) AS transactionVolume`
        ),

    getTransactionStatusCounts: (executor) =>
        executor.query(
            `SELECT status, COUNT(*) AS count
             FROM transactions
             GROUP BY status
             ORDER BY status`
        ),

    getRecentUsers: (executor) =>
        executor.query(
            `SELECT user_id AS userId, name, email, created_at AS createdAt
             FROM users
             WHERE LOWER(role) = 'user'
             ORDER BY created_at DESC, user_id DESC
             LIMIT 8`
        ),

    getRecentTransactions: (executor) =>
        executor.query(
            `${transactionSummary}
             ORDER BY tx.created_at DESC, tx.transaction_id DESC
             LIMIT 8`
        ),

    getRecentAccountActivity: (executor) =>
        executor.query(
            `SELECT te.entry_id AS entryId,
                    te.entry_type AS entryType,
                    te.amount,
                    te.balance_after AS balanceAfter,
                    tx.transaction_id AS transactionId,
                    tx.reference_number AS referenceNumber,
                    tx.transaction_type AS transactionType,
                    tx.status AS transactionStatus,
                    tx.created_at AS createdAt,
                    a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    u.user_id AS userId,
                    u.name AS accountHolder
             FROM transaction_entries te
             JOIN transactions tx ON tx.transaction_id = te.transaction_id
             JOIN accounts a ON a.account_id = te.account_id
             JOIN users u ON u.user_id = a.user_id
             ORDER BY tx.created_at DESC, te.entry_id DESC
             LIMIT 10`
        ),

    getUsers: (executor, filters) => {
        const where = userFilter(filters);
        const orderBy = {
            name_asc: "LOWER(u.name) ASC",
            name_desc: "LOWER(u.name) DESC",
            registration_asc: "u.created_at ASC",
            registration_desc: "u.created_at DESC",
            balance_asc: "COALESCE(account_totals.totalBalance, 0) ASC",
            balance_desc: "COALESCE(account_totals.totalBalance, 0) DESC"
        }[filters.sort];
        const [limit, offset] = pagination(filters);
        return executor.query(
            `SELECT u.user_id AS userId,
                    u.name,
                    u.email,
                    u.phone_number AS phoneNumber,
                    u.created_at AS createdAt,
                    u.status AS userStatus,
                    COALESCE(account_totals.accountCount, 0) AS accountCount,
                    account_totals.totalBalance,
                    account_totals.accountStatus,
                    account_totals.currency
             FROM users u
             LEFT JOIN (
                 SELECT user_id,
                        COUNT(*) AS accountCount,
                        SUM(current_balance) AS totalBalance,
                        MAX(currency) AS currency,
                        CASE
                            WHEN SUM(UPPER(status) = 'FROZEN') > 0 THEN 'FROZEN'
                            WHEN SUM(UPPER(status) = 'ACTIVE') > 0 THEN 'ACTIVE'
                            ELSE MAX(status)
                        END AS accountStatus
                 FROM accounts
                 GROUP BY user_id
             ) account_totals ON account_totals.user_id = u.user_id
             WHERE ${where.sql}
             ORDER BY ${orderBy}, u.user_id DESC
             LIMIT ? OFFSET ?`,
            [...where.values, limit, offset]
        );
    },

    countUsers: (executor, filters) => {
        const where = userFilter(filters);
        return executor.query(
            `SELECT COUNT(*) AS total
             FROM users u
             WHERE ${where.sql}`,
            where.values
        );
    },

    getUserDetails: (executor, userId) =>
        executor.query(
            `SELECT user_id AS userId,
                    name,
                    first_name AS firstName,
                    last_name AS lastName,
                    father_name AS fatherName,
                    email,
                    phone_number AS phoneNumber,
                    gender,
                    status AS userStatus,
                    kyc_status AS kycStatus,
                    created_at AS createdAt
             FROM users
             WHERE user_id = ? AND LOWER(role) = 'user'`,
            [userId]
        ),

    getUserAccounts: (executor, userId) =>
        executor.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status,
                    a.opened_at AS openedAt,
                    b.branch_name AS branchName,
                    b.branch_code AS branchCode,
                    NULL AS accountType
             FROM accounts a
             LEFT JOIN branches b ON b.branch_id = a.branch_id
             WHERE a.user_id = ?
             ORDER BY a.opened_at DESC, a.account_id DESC`,
            [userId]
        ),

    getTransactions: (executor, filters) => {
        const where = transactionFilter(filters);
        const orderBy = filters.sort === "amount_asc"
            ? "tx.total_amount ASC"
            : filters.sort === "amount_desc"
                ? "tx.total_amount DESC"
                : filters.sort === "date_asc"
                    ? "tx.created_at ASC"
                    : "tx.created_at DESC";
        const [limit, offset] = pagination(filters);
        return executor.query(
            `${transactionSummary}
             WHERE ${where.sql}
             ORDER BY ${orderBy}, tx.transaction_id DESC
             LIMIT ? OFFSET ?`,
            [...where.values, limit, offset]
        );
    },

    countTransactions: (executor, filters) => {
        const where = transactionFilter(filters);
        return executor.query(
            `SELECT COUNT(*) AS total
             FROM transactions tx
             WHERE ${where.sql}`,
            where.values
        );
    },

    getTransactionStatuses: (executor) =>
        executor.query(
            `SELECT DISTINCT status
             FROM transactions
             WHERE status IS NOT NULL
             ORDER BY status`
        ),

    getTransactionTypes: (executor) =>
        executor.query(
            `SELECT DISTINCT transaction_type AS transactionType
             FROM transactions
             WHERE transaction_type IS NOT NULL
             ORDER BY transaction_type`
        ),

    getAccountStatuses: (executor) =>
        executor.query(
            `SELECT DISTINCT status
             FROM accounts
             WHERE status IS NOT NULL
             ORDER BY status`
        ),

    getTransactionDetails: (executor, transactionId) =>
        executor.query(
            `${transactionSummary}
             WHERE tx.transaction_id = ?
             LIMIT 1`,
            [transactionId]
        ),

    getTransactionEntries: (executor, transactionId) =>
        executor.query(
            `SELECT te.entry_id AS entryId,
                    te.entry_type AS entryType,
                    te.amount,
                    te.balance_after AS balanceAfter,
                    a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.status AS accountStatus,
                    u.user_id AS userId,
                    u.name AS accountHolder,
                    u.email AS accountHolderEmail
             FROM transaction_entries te
             JOIN accounts a ON a.account_id = te.account_id
             JOIN users u ON u.user_id = a.user_id
             WHERE te.transaction_id = ?
             ORDER BY te.entry_id`,
            [transactionId]
        ),

    getAccounts: (executor, filters) => {
        const conditions = ["1 = 1"];
        const values = [];
        if (filters.status === "UNKNOWN") {
            conditions.push("a.status IS NULL");
        } else if (filters.status !== "ALL") {
            conditions.push("UPPER(a.status) = ?");
            values.push(filters.status);
        }
        if (filters.search) {
            const search = `%${filters.search}%`;
            conditions.push(
                "(LOWER(a.account_number) LIKE LOWER(?) OR LOWER(u.name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR CAST(u.user_id AS CHAR) LIKE ?)"
            );
            values.push(search, search, search, search);
        }
        if (filters.dateFrom) {
            conditions.push("a.opened_at >= ?");
            values.push(filters.dateFrom);
        }
        if (filters.dateTo) {
            conditions.push("a.opened_at < DATE_ADD(?, INTERVAL 1 DAY)");
            values.push(filters.dateTo);
        }
        const orderBy = filters.sort === "balance_asc"
            ? "a.current_balance ASC"
            : filters.sort === "date_asc"
                ? "a.opened_at ASC"
                : filters.sort === "date_desc"
                    ? "a.opened_at DESC"
                    : "a.current_balance DESC";
        const [limit, offset] = pagination(filters);
        return executor.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status AS accountStatus,
                    a.opened_at AS openedAt,
                    NULL AS accountType,
                    u.user_id AS userId,
                    u.name AS accountHolder,
                    u.email AS accountHolderEmail,
                    u.status AS userStatus
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             WHERE ${conditions.join(" AND ")}
             ORDER BY ${orderBy}, a.account_id DESC
             LIMIT ? OFFSET ?`,
            [...values, limit, offset]
        );
    },

    countAccounts: (executor, filters) => {
        const conditions = ["1 = 1"];
        const values = [];
        if (filters.status === "UNKNOWN") {
            conditions.push("a.status IS NULL");
        } else if (filters.status !== "ALL") {
            conditions.push("UPPER(a.status) = ?");
            values.push(filters.status);
        }
        if (filters.search) {
            const search = `%${filters.search}%`;
            conditions.push(
                "(LOWER(a.account_number) LIKE LOWER(?) OR LOWER(u.name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?) OR CAST(u.user_id AS CHAR) LIKE ?)"
            );
            values.push(search, search, search, search);
        }
        if (filters.dateFrom) {
            conditions.push("a.opened_at >= ?");
            values.push(filters.dateFrom);
        }
        if (filters.dateTo) {
            conditions.push("a.opened_at < DATE_ADD(?, INTERVAL 1 DAY)");
            values.push(filters.dateTo);
        }
        return executor.query(
            `SELECT COUNT(*) AS total
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             WHERE ${conditions.join(" AND ")}`,
            values
        );
    },

    getAccountDetails: (executor, accountId) =>
        executor.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    a.current_balance AS balance,
                    a.status AS accountStatus,
                    a.opened_at AS openedAt,
                    NULL AS accountType,
                    a.user_id AS userId,
                    u.name AS accountHolder,
                    u.email AS accountHolderEmail,
                    u.phone_number AS accountHolderPhone,
                    u.status AS userStatus,
                    b.branch_name AS branchName,
                    b.branch_code AS branchCode
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             LEFT JOIN branches b ON b.branch_id = a.branch_id
             WHERE a.account_id = ?`,
            [accountId]
        ),

    getUserTransactions: (executor, userId, filters) => {
        const where = transactionFilter(filters, userId);
        const orderBy = filters.sort === "amount_asc"
            ? "amount ASC"
            : filters.sort === "amount_desc"
                ? "amount DESC"
                : filters.sort === "date_asc"
                    ? "createdAt ASC"
                    : "createdAt DESC";
        const [limit, offset] = pagination(filters);
        return executor.query(
            `${transactionSummary.replace("SELECT tx.transaction_id", "SELECT DISTINCT tx.transaction_id")}
             JOIN transaction_entries a_entry ON a_entry.transaction_id = tx.transaction_id
             JOIN accounts a ON a.account_id = a_entry.account_id
             WHERE ${where.sql}
             ORDER BY ${orderBy}, transactionId DESC
             LIMIT ? OFFSET ?`,
            [...where.values, limit, offset]
        );
    },

    countUserTransactions: (executor, userId, filters) => {
        const where = transactionFilter(filters, userId);
        return executor.query(
            `SELECT COUNT(DISTINCT tx.transaction_id) AS total
             FROM transactions tx
             JOIN transaction_entries a_entry ON a_entry.transaction_id = tx.transaction_id
             JOIN accounts a ON a.account_id = a_entry.account_id
             WHERE ${where.sql}`,
            where.values
        );
    },

    getAccountTransactions: (executor, accountId, filters) => {
        const where = transactionFilter(filters, null, accountId);
        const orderBy = filters.sort === "amount_asc"
            ? "amount ASC"
            : filters.sort === "amount_desc"
                ? "amount DESC"
                : filters.sort === "date_asc"
                    ? "createdAt ASC"
                    : "createdAt DESC";
        const [limit, offset] = pagination(filters);
        return executor.query(
            `${transactionSummary.replace("SELECT tx.transaction_id", "SELECT DISTINCT tx.transaction_id")}
             JOIN transaction_entries a_entry ON a_entry.transaction_id = tx.transaction_id
             JOIN accounts a ON a.account_id = a_entry.account_id
             WHERE ${where.sql}
             ORDER BY ${orderBy}, transactionId DESC
             LIMIT ? OFFSET ?`,
            [...where.values, limit, offset]
        );
    },

    countAccountTransactions: (executor, accountId, filters) => {
        const where = transactionFilter(filters, null, accountId);
        return executor.query(
            `SELECT COUNT(DISTINCT tx.transaction_id) AS total
             FROM transactions tx
             JOIN transaction_entries a_entry ON a_entry.transaction_id = tx.transaction_id
             JOIN accounts a ON a.account_id = a_entry.account_id
             WHERE ${where.sql}`,
            where.values
        );
    },

    getEmployeeProfile: (executor, userId) =>
        executor.query(
            `SELECT u.user_id AS userId,
                    u.name,
                    u.email,
                    u.phone_number AS phoneNumber,
                    u.status AS userStatus,
                    u.created_at AS createdAt,
                    e.employee_id AS employeeId,
                    e.employee_code AS employeeCode,
                    e.designation,
                    e.hire_date AS hireDate,
                    b.branch_name AS branchName,
                    b.branch_code AS branchCode
             FROM users u
             JOIN employees e ON e.user_id = u.user_id
             LEFT JOIN branches b ON b.branch_id = e.branch_id
             WHERE u.user_id = ? AND LOWER(u.role) = 'employee'`,
            [userId]
        ),

    searchUsers: (executor, search) => {
        const term = `%${search}%`;
        return executor.query(
            `SELECT user_id AS userId, name, email
             FROM users
             WHERE LOWER(role) = 'user'
               AND (LOWER(name) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?)
                    OR CAST(user_id AS CHAR) LIKE ?)
             ORDER BY name
             LIMIT 5`,
            [term, term, term]
        );
    },

    searchAccounts: (executor, search) => {
        const term = `%${search}%`;
        return executor.query(
            `SELECT a.account_id AS accountId,
                    a.account_number AS accountNumber,
                    a.currency,
                    u.user_id AS userId,
                    u.name AS accountHolder
             FROM accounts a
             JOIN users u ON u.user_id = a.user_id
             WHERE LOWER(a.account_number) LIKE LOWER(?)
                OR LOWER(u.name) LIKE LOWER(?)
                OR CAST(a.account_id AS CHAR) LIKE ?
             ORDER BY a.account_id DESC
             LIMIT 5`,
            [term, term, term]
        );
    },

    searchTransactions: (executor, search) => {
        const term = `%${search}%`;
        return executor.query(
            `${transactionSummary}
             WHERE tx.reference_number LIKE ?
                OR CAST(tx.transaction_id AS CHAR) LIKE ?
             ORDER BY tx.created_at DESC
             LIMIT 5`,
            [term, term]
        );
    }
};

module.exports = employeeQueries;

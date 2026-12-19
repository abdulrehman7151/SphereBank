const loanQueries = {
    getAccountForUser: (executor, userId, lock = false) =>
        executor.query(
            `SELECT account_id AS accountId,
                    account_number AS accountNumber,
                    currency,
                    current_balance AS balance,
                    status
             FROM accounts
             WHERE user_id = ?
             ORDER BY account_id
             LIMIT 2${lock ? " FOR UPDATE" : ""}`,
            [userId]
        ),

    getOutstandingLoan: (executor, userId, lock = false) =>
        executor.query(
            `SELECT loan_id AS loanId,
                    user_id AS userId,
                    principal_amount AS principalAmount,
                    interest_rate AS interestRate,
                    status,
                    created_at AS createdAt,
                    approved_at AS approvedAt,
                    paid_at AS paidAt,
                    TIMESTAMPDIFF(MONTH, approved_at, CURRENT_TIMESTAMP) AS monthsElapsed
             FROM loans
             WHERE user_id = ?
               AND status IN ('PENDING', 'APPROVED')
             ORDER BY created_at DESC, loan_id DESC
             LIMIT 1${lock ? " FOR UPDATE" : ""}`,
            [userId]
        ),

    getLatestLoan: (executor, userId) =>
        executor.query(
            `SELECT loan_id AS loanId,
                    user_id AS userId,
                    principal_amount AS principalAmount,
                    interest_rate AS interestRate,
                    status,
                    created_at AS createdAt,
                    approved_at AS approvedAt,
                    paid_at AS paidAt,
                    TIMESTAMPDIFF(MONTH, approved_at, CURRENT_TIMESTAMP) AS monthsElapsed
             FROM loans
             WHERE user_id = ?
             ORDER BY created_at DESC, loan_id DESC
             LIMIT 1`,
            [userId]
        ),

    createApplication: (connection, userId, amount) =>
        connection.query(
            `INSERT INTO loans
             (user_id, loan_type, principal_amount, interest_rate, status, created_at)
             VALUES (?, 'PERSONAL', ?, 2.50, 'PENDING', CURRENT_TIMESTAMP)`,
            [userId, amount]
        ),

    getApprovedLoanForUpdate: (connection, userId) =>
        connection.query(
            `SELECT loan_id AS loanId,
                    principal_amount AS principalAmount,
                    interest_rate AS interestRate,
                    status,
                    approved_at AS approvedAt,
                    TIMESTAMPDIFF(MONTH, approved_at, CURRENT_TIMESTAMP) AS monthsElapsed
             FROM loans
             WHERE user_id = ?
               AND status = 'APPROVED'
             ORDER BY approved_at DESC, loan_id DESC
             LIMIT 1
             FOR UPDATE`,
            [userId]
        ),

    markLoanPaid: (connection, loanId) =>
        connection.query(
            `UPDATE loans
             SET status = 'PAID', paid_at = CURRENT_TIMESTAMP
             WHERE loan_id = ? AND status = 'APPROVED'`,
            [loanId]
        ),

    decreaseAccountBalance: (connection, accountId, amount) =>
        connection.query(
            `UPDATE accounts
             SET current_balance = current_balance - ?
             WHERE account_id = ?
               AND UPPER(status) = 'ACTIVE'
               AND current_balance >= ?`,
            [amount, accountId, amount]
        ),

    createLoanTransaction: (connection, transaction) =>
        connection.query(
            `INSERT INTO transactions
             (reference_number, transaction_type, total_amount, currency,
              status, initiated_by_user, created_at)
             VALUES (?, ?, ?, ?, 'COMPLETED', ?, CURRENT_TIMESTAMP)`,
            [
                transaction.referenceNumber,
                transaction.type,
                transaction.amount,
                transaction.currency,
                transaction.userId
            ]
        )
};

module.exports = loanQueries;

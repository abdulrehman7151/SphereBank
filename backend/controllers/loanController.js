const { randomBytes } = require("crypto");
const db = require("../config/db");
const bankingQueries = require("../queries/bankingQueries");
const loanQueries = require("../queries/loanQueries");

const MINIMUM_BALANCE_CENTS = 10_000_000n;
const ONE_MILLION_CENTS = 100_000_000n;
const FIVE_MILLION_CENTS = 500_000_000n;
const INTEREST_RATE_BASIS_POINTS = 250n;

function parseCents(value) {
    if (typeof value !== "string" && typeof value !== "number") return null;
    const text = String(value);
    if (!/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(text)) return null;
    const [whole, fraction = ""] = text.split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function formatCents(cents) {
    return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

function maximumLoanCents(balanceCents) {
    if (balanceCents <= ONE_MILLION_CENTS) {
        return balanceCents * 15n / 10n;
    }
    if (balanceCents < FIVE_MILLION_CENTS) {
        return balanceCents * 2n;
    }
    return balanceCents * 3n;
}

function eligibility(account) {
    if (!account) {
        return { eligible: false, reason: "No bank account is linked to your profile." };
    }
    if (String(account.status).toUpperCase() !== "ACTIVE") {
        return { eligible: false, reason: "Your account must be active and not frozen to apply." };
    }
    if (String(account.currency).toUpperCase() !== "PKR") {
        return { eligible: false, reason: "Loan eligibility is currently available for PKR accounts only." };
    }

    const balanceCents = parseCents(account.balance);
    if (balanceCents === null) {
        return { eligible: false, reason: "Your account balance is unavailable." };
    }
    if (balanceCents <= MINIMUM_BALANCE_CENTS) {
        return {
            eligible: false,
            reason: "Your account balance must be greater than PKR 100,000."
        };
    }

    return {
        eligible: true,
        balanceCents,
        maximumLoanCents: maximumLoanCents(balanceCents)
    };
}

function calculatePayoffCents(principalCents, monthsElapsed) {
    const months = BigInt(Math.max(0, Number(monthsElapsed) || 0));
    const interestNumerator = principalCents * INTEREST_RATE_BASIS_POINTS * months;
    const interestCents = (interestNumerator + 5000n) / 10000n;
    return principalCents + interestCents;
}

function presentLoan(loan) {
    if (!loan) return null;
    const result = {
        loanId: String(loan.loanId),
        principalAmount: String(loan.principalAmount),
        interestRate: Number(loan.interestRate),
        status: loan.status,
        createdAt: loan.createdAt,
        approvedAt: loan.approvedAt,
        paidAt: loan.paidAt
    };
    if (loan.status === "APPROVED") {
        const principalCents = parseCents(loan.principalAmount);
        if (principalCents === null) throw new Error("The stored loan amount is invalid.");
        const monthsElapsed = Number(loan.monthsElapsed) || 0;
        result.monthsElapsed = monthsElapsed;
        result.payoffAmount = formatCents(
            calculatePayoffCents(principalCents, monthsElapsed)
        );
    }
    return result;
}

function loanError(res, status, message) {
    return res.status(status).json({ message });
}

async function getMyLoan(req, res) {
    try {
        const [[accounts], [outstandingLoans], [latestLoans]] = await Promise.all([
            loanQueries.getAccountForUser(db, req.user.userId),
            loanQueries.getOutstandingLoan(db, req.user.userId),
            loanQueries.getLatestLoan(db, req.user.userId)
        ]);
        if (accounts.length > 1) {
            return loanError(res, 409, "Your profile has multiple bank accounts. Contact support.");
        }

        const account = accounts[0] || null;
        const result = eligibility(account);
        const outstandingLoan = outstandingLoans[0] || null;
        const latestLoan = outstandingLoan || latestLoans[0] || null;
        return res.json({
            account: account
                ? {
                    accountNumber: account.accountNumber,
                    currency: account.currency,
                    balance: String(account.balance),
                    status: account.status
                }
                : null,
            eligibility: {
                eligible: result.eligible,
                reason: result.reason || null,
                maximumLoanAmount: result.maximumLoanCents === undefined
                    ? null
                    : formatCents(result.maximumLoanCents),
                interestRateMonthly: 2.5
            },
            hasOutstandingLoan: Boolean(outstandingLoan),
            loan: presentLoan(latestLoan)
        });
    } catch (error) {
        console.error("Unable to load loan details:", error.message);
        return loanError(res, 500, "Unable to load your loan details.");
    }
}

async function applyForLoan(req, res) {
    const amountCents = parseCents(req.body?.amount);
    if (amountCents === null || amountCents <= 0n) {
        return loanError(res, 400, "Enter a valid loan amount.");
    }

    let connection;
    let transactionStarted = false;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const [accounts] = await loanQueries.getAccountForUser(
            connection,
            req.user.userId,
            true
        );
        if (accounts.length !== 1) {
            await connection.rollback();
            transactionStarted = false;
            return loanError(res, 409, "A single bank account is required to apply for a loan.");
        }
        const account = accounts[0];
        const eligibilityResult = eligibility(account);
        if (!eligibilityResult.eligible) {
            await connection.rollback();
            transactionStarted = false;
            return loanError(res, 403, eligibilityResult.reason);
        }

        const [outstandingLoans] = await loanQueries.getOutstandingLoan(
            connection,
            req.user.userId,
            true
        );
        if (outstandingLoans.length > 0) {
            await connection.rollback();
            transactionStarted = false;
            return loanError(res, 409, "You already have a pending or unpaid loan.");
        }
        if (amountCents > eligibilityResult.maximumLoanCents) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(400).json({
                message: `The maximum loan available is PKR ${formatCents(eligibilityResult.maximumLoanCents)}.`,
                maximumLoanAmount: formatCents(eligibilityResult.maximumLoanCents)
            });
        }

        const [application] = await loanQueries.createApplication(
            connection,
            req.user.userId,
            formatCents(amountCents)
        );
        await connection.commit();
        transactionStarted = false;
        return res.status(201).json({
            loan: {
                loanId: String(application.insertId),
                principalAmount: formatCents(amountCents),
                interestRate: 2.5,
                status: "PENDING",
                createdAt: new Date().toISOString(),
                approvedAt: null,
                paidAt: null
            }
        });
    } catch (error) {
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Loan application rollback failed:", rollbackError.message);
            }
        }
        console.error("Unable to submit loan application:", error.message);
        return loanError(res, 500, "Unable to submit your loan application.");
    } finally {
        if (connection) connection.release();
    }
}

async function payLoan(req, res) {
    let connection;
    let transactionStarted = false;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const [accounts] = await loanQueries.getAccountForUser(
            connection,
            req.user.userId,
            true
        );
        if (accounts.length !== 1) {
            await connection.rollback();
            transactionStarted = false;
            return loanError(res, 409, "Your bank account is unavailable.");
        }
        const account = accounts[0];
        if (String(account.status).toUpperCase() !== "ACTIVE") {
            await connection.rollback();
            transactionStarted = false;
            return loanError(res, 403, "Your account must be active to pay your loan.");
        }

        const [loans] = await loanQueries.getApprovedLoanForUpdate(
            connection,
            req.user.userId
        );
        if (loans.length === 0) {
            await connection.rollback();
            transactionStarted = false;
            return loanError(res, 404, "You do not have an unpaid approved loan.");
        }
        const loan = loans[0];
        const principalCents = parseCents(loan.principalAmount);
        const balanceCents = parseCents(account.balance);
        if (principalCents === null || balanceCents === null) {
            throw new Error("The stored loan or account balance is invalid.");
        }
        const monthsElapsed = Number(loan.monthsElapsed) || 0;
        const payoffCents = calculatePayoffCents(
            principalCents,
            monthsElapsed
        );
        if (balanceCents < payoffCents) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(400).json({
                message: `Your balance is not enough to pay the full loan amount of PKR ${formatCents(payoffCents)}.`,
                payoffAmount: formatCents(payoffCents)
            });
        }

        const amount = formatCents(payoffCents);
        const [balanceUpdate] = await loanQueries.decreaseAccountBalance(
            connection,
            account.accountId,
            amount
        );
        if (balanceUpdate.affectedRows !== 1) {
            throw new Error("Unable to deduct the loan payoff from the account.");
        }
        const referenceNumber = `BSREPAY${Date.now()}${randomBytes(6).toString("hex").toUpperCase()}`;
        const [transaction] = await loanQueries.createLoanTransaction(connection, {
            referenceNumber,
            type: "LOAN_REPAYMENT",
            amount,
            currency: account.currency,
            userId: req.user.userId
        });
        await bankingQueries.createEntry(connection, {
            transactionId: transaction.insertId,
            accountId: account.accountId,
            entryType: "DEBIT",
            amount,
            balanceAfter: formatCents(balanceCents - payoffCents)
        });
        const [updateResult] = await loanQueries.markLoanPaid(connection, loan.loanId);
        if (updateResult.affectedRows !== 1) {
            throw new Error("Unable to mark the loan as paid.");
        }
        await connection.commit();
        transactionStarted = false;
        return res.json({
            loan: {
                loanId: String(loan.loanId),
                status: "PAID",
                paidAmount: amount,
                accountBalance: formatCents(balanceCents - payoffCents),
                monthsElapsed
            }
        });
    } catch (error) {
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Loan payment rollback failed:", rollbackError.message);
            }
        }
        console.error("Unable to pay loan:", error.message);
        return loanError(res, 500, "Unable to pay this loan.");
    } finally {
        if (connection) connection.release();
    }
}

module.exports = {
    getMyLoan,
    applyForLoan,
    payLoan
};

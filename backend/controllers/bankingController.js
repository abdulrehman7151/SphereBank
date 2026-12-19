const { randomBytes } = require("crypto");
const db = require("../config/db");
const bankingQueries = require("../queries/bankingQueries");

async function findRecipient(executor, accountNumber) {
    const [recipients] = await bankingQueries.getRecipientByAccountNumber(
        executor,
        accountNumber
    );
    if (recipients.length > 1) {
        return { error: "More than one account matches this mobile number. Contact support." };
    }
    return { recipient: recipients[0] };
}

function parseAmount(amount) {
    if (typeof amount !== "string" && typeof amount !== "number") return null;

    const value = String(amount);
    if (!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(value)) return null;

    const [whole, fraction = ""] = value.split(".");
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
    return cents > 0n ? cents : null;
}

function toCents(value) {
    const [whole, fraction = ""] = String(value).split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function formatCents(cents) {
    return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

function validBalance(value) {
    return /^\d+(?:\.\d{1,2})?$/.test(String(value));
}

function accountIsTransferable(account) {
    return (
        account &&
        String(account.status).toUpperCase() === "ACTIVE" &&
        String(account.userStatus).toUpperCase() === "ACTIVE" &&
        typeof account.accountNumber === "string" &&
        account.accountNumber.length > 0 &&
        /^[A-Z]{3}$/.test(String(account.currency)) &&
        validBalance(account.balance)
    );
}

async function getSenderAccount(executor, userId) {
    const [accounts] = await bankingQueries.getActiveAccountForUser(executor, userId);
    if (accounts.length > 1) {
        return { error: "Your profile has multiple active accounts. Contact support." };
    }
    if (accounts.length === 0) {
        return { error: "No active bank account is linked to your profile." };
    }
    if (!accountIsTransferable(accounts[0])) {
        return { error: "Your bank account is restricted or missing required details." };
    }
    return { account: accounts[0] };
}

function validateTransfer(sender, recipient, amountCents, userId) {
    if (!recipient) return "Account does not exist.";
    if (String(recipient.userId) === String(userId)) {
        return "You cannot send money to your own account.";
    }
    if (!accountIsTransferable(recipient)) {
        return "The recipient account is inactive or cannot receive transfers.";
    }
    if (sender.currency !== recipient.currency) {
        return "Transfers require both accounts to use the same currency.";
    }
    if (toCents(sender.balance) < amountCents) {
        return "Insufficient funds.";
    }
    return null;
}

function transferDetails(sender, recipient, amountCents) {
    return {
        from: {
            name: sender.accountHolder,
            accountNumber: sender.accountNumber
        },
        to: {
            name: recipient.accountHolder,
            accountNumber: recipient.accountNumber
        },
        amount: formatCents(amountCents),
        currency: sender.currency
    };
}

async function getMyAccount(req, res) {
    try {
        const [rows] = await db.query(
            bankingQueries.getMyAccount,
            [req.user.userId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: "Account profile not found." });
        }
        if (rows.length > 1) {
            return res.status(409).json({
                message: "Your profile has multiple bank accounts. Contact support."
            });
        }

        const row = rows[0];
        const hasAccount = row.accountId !== null;
        return res.json({
            profile: {
                userId: String(row.userId),
                name: row.name,
                fatherName: row.fatherName,
                email: row.email,
                phoneNumber: row.phoneNumber,
                gender: row.gender,
                role: row.role,
                status: row.userStatus,
                createdAt: row.userCreatedAt,
                kycStatus: row.kycStatus
            },
            account: hasAccount
                ? {
                    accountId: String(row.accountId),
                    accountNumber: row.accountNumber,
                    currency: row.currency,
                    balance: row.balance,
                    status: row.accountStatus,
                    openedAt: row.openedAt,
                    branchCode: row.branchCode,
                    branchName: row.branchName,
                    branchAddress: row.branchAddress
                }
                : null
        });
    } catch (error) {
        console.error("Unable to load account profile:", error.message);
        return res.status(500).json({ message: "Unable to load your account details." });
    }
}

async function getRecentActivity(req, res) {
    try {
        const [rows] = await bankingQueries.getRecentActivity(db, req.user.userId);
        return res.json({
            activity: rows.map((row) => ({
                ...row,
                entryId: String(row.entryId),
                amount: row.amount === null ? null : String(row.amount)
            }))
        });
    } catch (error) {
        console.error("Unable to load recent activity:", error.message);
        return res.status(500).json({ message: "Unable to load recent account activity." });
    }
}

async function getTransactionHistory(req, res) {
    const validPeriods = ["daily", "monthly", "yearly"];
    const period = req.query.period || "monthly";
    if (!validPeriods.includes(period)) {
        return res.status(400).json({
            message: "Choose a daily, monthly, or yearly history period."
        });
    }

    try {
        const [rows] = await bankingQueries.getTransactionHistory(
            db,
            req.user.userId,
            period
        );
        return res.json({
            activity: rows.map((row) => ({
                ...row,
                entryId: String(row.entryId),
                amount: row.amount === null ? null : String(row.amount)
            }))
        });
    } catch (error) {
        console.error("Unable to load transaction history:", error.message);
        return res.status(500).json({ message: "Unable to load transaction history." });
    }
}

async function getBeneficiaries(req, res) {
    try {
        const [rows] = await bankingQueries.getBeneficiaries(db, req.user.userId);
        return res.json({
            beneficiaries: rows.map((row) => ({
                beneficiaryId: String(row.beneficiaryId),
                accountNumber: row.accountNumber,
                name: row.name,
                accountHolderName: row.accountHolderName
            }))
        });
    } catch (error) {
        console.error("Unable to load beneficiaries:", error.message);
        return res.status(500).json({ message: "Unable to load saved beneficiaries." });
    }
}

async function addBeneficiary(req, res) {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const accountNumber = typeof body.accountNumber === "string"
        ? body.accountNumber.trim()
        : "";
    const nickname = typeof body.name === "string" ? body.name.trim() : "";

    if (
        accountNumber.length < 6 ||
        accountNumber.length > 50 ||
        !nickname ||
        nickname.length > 100
    ) {
        return res.status(400).json({
            message: "Enter a valid account number and beneficiary name."
        });
    }

    try {
        const recipientResult = await findRecipient(db, accountNumber);
        if (recipientResult.error) {
            return res.status(409).json({ message: recipientResult.error });
        }
        const recipient = recipientResult.recipient;
        if (!recipient) {
            return res.status(404).json({ message: "Account does not exist." });
        }
        if (String(recipient.userId) === String(req.user.userId)) {
            return res.status(400).json({ message: "You cannot add your own account as a beneficiary." });
        }
        if (!accountIsTransferable(recipient)) {
            return res.status(400).json({ message: "The recipient account is inactive or cannot receive transfers." });
        }

        const [result] = await bankingQueries.saveBeneficiary(
            db,
            req.user.userId,
            recipient.accountId,
            nickname
        );
        return res.status(201).json({
            beneficiary: {
                beneficiaryId: String(result.insertId || recipient.accountId),
                accountNumber: recipient.accountNumber,
                name: nickname,
                accountHolderName: recipient.accountHolder
            }
        });
    } catch (error) {
        console.error("Unable to save beneficiary:", error.message);
        return res.status(500).json({ message: "Unable to save this beneficiary." });
    }
}

async function previewTransfer(req, res) {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const accountNumber = typeof body.recipientAccountNumber === "string"
        ? body.recipientAccountNumber.trim()
        : "";
    const amountCents = parseAmount(body.amount);

    if (accountNumber.length < 6 || accountNumber.length > 50 || amountCents === null) {
        return res.status(400).json({
            message: "Enter a valid recipient account number and amount."
        });
    }

    try {
        const senderResult = await getSenderAccount(db, req.user.userId);
        if (senderResult.error) {
            return res.status(409).json({ message: senderResult.error });
        }

        const recipientResult = await findRecipient(db, accountNumber);
        if (recipientResult.error) {
            return res.status(409).json({ message: recipientResult.error });
        }
        const recipient = recipientResult.recipient;
        if (!recipient) {
            return res.status(404).json({ message: "Account does not exist." });
        }
        const errorMessage = validateTransfer(
            senderResult.account,
            recipient,
            amountCents,
            req.user.userId
        );
        if (errorMessage) {
            return res.status(400).json({ message: errorMessage });
        }

        return res.json({
            payment: transferDetails(senderResult.account, recipient, amountCents)
        });
    } catch (error) {
        console.error("Unable to validate transfer:", error.message);
        return res.status(500).json({ message: "Unable to validate this transfer." });
    }
}

async function sendTransfer(req, res) {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const accountNumber = typeof body.recipientAccountNumber === "string"
        ? body.recipientAccountNumber.trim()
        : "";
    if (body.saveBeneficiary !== undefined && typeof body.saveBeneficiary !== "boolean") {
        return res.status(400).json({ message: "Invalid beneficiary save option." });
    }
    const shouldSaveBeneficiary = body.saveBeneficiary === true;
    const amountCents = parseAmount(body.amount);
    if (accountNumber.length < 6 || accountNumber.length > 50 || amountCents === null) {
        return res.status(400).json({
            message: "Enter a valid recipient account number and amount."
        });
    }

    let connection;
    let transactionStarted = false;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;

        const senderResult = await getSenderAccount(connection, req.user.userId);
        if (senderResult.error) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(409).json({ message: senderResult.error });
        }
        const recipientResult = await findRecipient(connection, accountNumber);
        if (recipientResult.error) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(409).json({ message: recipientResult.error });
        }
        const recipientBeforeLock = recipientResult.recipient;
        if (!recipientBeforeLock) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(404).json({ message: "Account does not exist." });
        }

        const accountIds = [
            String(senderResult.account.accountId),
            String(recipientBeforeLock.accountId)
        ].sort((left, right) => (BigInt(left) < BigInt(right) ? -1 : 1));
        const [lockedAccounts] = await bankingQueries.lockTransferAccounts(
            connection,
            accountIds
        );
        const sender = lockedAccounts.find(
            (account) => String(account.accountId) === String(senderResult.account.accountId)
        );
        const recipient = lockedAccounts.find(
            (account) => String(account.accountId) === String(recipientBeforeLock.accountId)
        );
        if (!sender || String(sender.userId) !== String(req.user.userId)) {
            await connection.rollback();
            transactionStarted = false;
            return res.status(409).json({ message: "Your source account is no longer available." });
        }

        const validationError = validateTransfer(
            sender,
            recipient,
            amountCents,
            req.user.userId
        );
        if (validationError) {
            await connection.rollback();
            transactionStarted = false;
            const statusCode = validationError === "Account does not exist." ? 404 : 400;
            return res.status(statusCode).json({ message: validationError });
        }

        const amount = formatCents(amountCents);
        const [debitResult] = await bankingQueries.updateBalance(
            connection,
            sender.accountId,
            amount,
            "debit"
        );
        if (debitResult.affectedRows !== 1) {
            throw new Error("Unable to debit the sender account.");
        }
        const [creditResult] = await bankingQueries.updateBalance(
            connection,
            recipient.accountId,
            amount,
            "credit"
        );
        if (creditResult.affectedRows !== 1) {
            throw new Error("Unable to credit the recipient account.");
        }

        const referenceNumber = `BS${Date.now()}${randomBytes(8).toString("hex").toUpperCase()}`;
        const [transactionResult] = await bankingQueries.createTransaction(
            connection,
            {
                referenceNumber,
                amount,
                currency: sender.currency,
                userId: req.user.userId
            }
        );
        const [transactionRows] = await bankingQueries.getTransactionCreatedAt(
            connection,
            transactionResult.insertId
        );
        await bankingQueries.createEntry(connection, {
            transactionId: transactionResult.insertId,
            accountId: sender.accountId,
            entryType: "DEBIT",
            amount,
            balanceAfter: formatCents(toCents(sender.balance) - amountCents)
        });
        await bankingQueries.createEntry(connection, {
            transactionId: transactionResult.insertId,
            accountId: recipient.accountId,
            entryType: "CREDIT",
            amount,
            balanceAfter: formatCents(toCents(recipient.balance) + amountCents)
        });
        if (shouldSaveBeneficiary) {
            await bankingQueries.saveBeneficiary(
                connection,
                req.user.userId,
                recipient.accountId,
                null
            );
        }

        await connection.commit();
        transactionStarted = false;
        return res.status(201).json({
            transfer: {
                referenceNumber,
                amount,
                currency: sender.currency,
                status: "COMPLETED",
                createdAt: transactionRows[0].createdAt,
                beneficiarySaved: shouldSaveBeneficiary
            }
        });
    } catch (error) {
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Transfer rollback failed:", rollbackError.message);
            }
        }
        console.error("Transfer failed:", error.message);
        return res.status(500).json({ message: "Unable to send this payment." });
    } finally {
        if (connection) connection.release();
    }
}

module.exports = {
    getMyAccount,
    getRecentActivity,
    getTransactionHistory,
    getBeneficiaries,
    addBeneficiary,
    previewTransfer,
    sendTransfer,
    parseAmount
};

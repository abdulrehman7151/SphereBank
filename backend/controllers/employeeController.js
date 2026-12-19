const db = require("../config/db");
const employeeQueries = require("../queries/employeeQueries");

const userSorts = new Set([
    "name_asc", "name_desc", "registration_asc", "registration_desc",
    "balance_asc", "balance_desc"
]);
const accountSorts = new Set([
    "balance_asc", "balance_desc", "date_asc", "date_desc"
]);
const transactionSorts = new Set([
    "date_asc", "date_desc", "amount_asc", "amount_desc"
]);

function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parsePage(query) {
    const parseValue = (value, fallback) => {
        if (value === undefined) return fallback;
        if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
        const parsed = Number(value);
        return Number.isSafeInteger(parsed) ? parsed : null;
    };
    const page = parseValue(query.page, 1);
    const pageSize = parseValue(query.pageSize, 20);
    if (page === null || pageSize === null) return null;
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
        !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
        return null;
    }
    return { page, pageSize };
}

function parseDateFilters(query) {
    const dateFrom = query.dateFrom === undefined ? "" : query.dateFrom;
    const dateTo = query.dateTo === undefined ? "" : query.dateTo;
    if (typeof dateFrom !== "string" || typeof dateTo !== "string") return null;
    if ((dateFrom && !isValidDate(dateFrom)) || (dateTo && !isValidDate(dateTo))) {
        return null;
    }
    if (dateFrom && dateTo && dateFrom > dateTo) return null;
    return { dateFrom, dateTo };
}

function parseSearch(query) {
    if (query.search !== undefined && typeof query.search !== "string") return null;
    const search = query.search === undefined ? "" : query.search.trim();
    return search.length <= 100 ? search : null;
}

function parseCommonFilters(query, sortValues) {
    const page = parsePage(query);
    const dates = parseDateFilters(query);
    const search = parseSearch(query);
    if (query.sort !== undefined && typeof query.sort !== "string") return null;
    const sort = typeof query.sort === "string" ? query.sort : sortValues[0];
    if (!page || !dates || search === null || !sortValues.includes(sort)) return null;
    return { ...page, ...dates, search, sort };
}

function parseStringFilter(query, key, fallback = "ALL") {
    if (query[key] === undefined) return fallback;
    if (typeof query[key] !== "string") return null;
    const value = query[key].trim().toUpperCase();
    return value.length <= 50 ? (value || fallback) : null;
}

function parseId(value) {
    const id = String(value || "");
    return /^\d{1,19}$/.test(id) ? id : null;
}

function serializeRows(rows, identifiers) {
    return rows.map((row) => {
        const serialized = { ...row };
        for (const key of identifiers) {
            if (serialized[key] !== null && serialized[key] !== undefined) {
                serialized[key] = String(serialized[key]);
            }
        }
        for (const key of ["accountNumber", "sourceAccountNumber", "destinationAccountNumber"]) {
            if (typeof serialized[key] === "string") {
                serialized[key] = `•••• ${serialized[key].slice(-4)}`;
            }
        }
        return serialized;
    });
}

function paginationResponse(filters, total) {
    return {
        page: filters.page,
        pageSize: filters.pageSize,
        total: Number(total),
        totalPages: Math.ceil(Number(total) / filters.pageSize)
    };
}

function invalidFilters(res, message) {
    return res.status(400).json({ message });
}

async function getDashboard(req, res) {
    try {
        const [
            [statsRows],
            [statusRows],
            [recentUsers],
            [recentTransactions],
            [recentActivity]
        ] = await Promise.all([
            employeeQueries.getDashboardStats(db),
            employeeQueries.getTransactionStatusCounts(db),
            employeeQueries.getRecentUsers(db),
            employeeQueries.getRecentTransactions(db),
            employeeQueries.getRecentAccountActivity(db)
        ]);
        const stats = statsRows[0] || {};
        return res.json({
            stats: Object.fromEntries(
                Object.entries(stats).map(([key, value]) => [key, String(value ?? 0)])
            ),
            transactionStatuses: statusRows.map((row) => ({
                status: row.status,
                count: String(row.count)
            })),
            recentUsers: serializeRows(recentUsers, ["userId"]),
            recentTransactions: serializeRows(recentTransactions, [
                "transactionId", "initiatedByUserId", "sourceAccountId", "destinationAccountId"
            ]),
            recentAccountActivity: serializeRows(recentActivity, [
                "entryId", "transactionId", "accountId", "userId"
            ])
        });
    } catch (error) {
        console.error("Unable to load employee dashboard:", error.message);
        return res.status(500).json({ message: "Unable to load the employee dashboard." });
    }
}

async function getUsers(req, res) {
    const filters = parseCommonFilters(req.query, [
        "registration_desc", "registration_asc", "name_asc", "name_desc",
        "balance_desc", "balance_asc"
    ]);
    const accountStatus = parseStringFilter(req.query, "accountStatus");
    if (!filters || accountStatus === null) {
        return invalidFilters(res, "Invalid user search, sort, date, or account-status filters.");
    }
    Object.assign(filters, { accountStatus });
    try {
        const [[rows], [countRows], [statusRows]] = await Promise.all([
            employeeQueries.getUsers(db, filters),
            employeeQueries.countUsers(db, filters),
            employeeQueries.getAccountStatuses(db)
        ]);
        return res.json({
            users: serializeRows(rows, ["userId"]),
            accountStatuses: statusRows.map((row) => row.status),
            pagination: paginationResponse(filters, countRows[0].total),
            filters
        });
    } catch (error) {
        console.error("Unable to load employee users:", error.message);
        return res.status(500).json({ message: "Unable to load users." });
    }
}

async function getUserDetails(req, res) {
    const userId = parseId(req.params.userId);
    if (!userId) return invalidFilters(res, "Provide a valid user ID.");
    try {
        const [[users], [accounts]] = await Promise.all([
            employeeQueries.getUserDetails(db, userId),
            employeeQueries.getUserAccounts(db, userId)
        ]);
        if (users.length === 0) return res.status(404).json({ message: "User not found." });
        return res.json({
            user: serializeRows(users, ["userId"])[0],
            accounts: serializeRows(accounts, ["accountId", "accountNumber"])
        });
    } catch (error) {
        console.error("Unable to load employee user details:", error.message);
        return res.status(500).json({ message: "Unable to load user details." });
    }
}

async function getUserTransactions(req, res) {
    const userId = parseId(req.params.userId);
    const filters = parseCommonFilters(req.query, [
        "date_desc", "date_asc", "amount_desc", "amount_asc"
    ]);
    const status = parseStringFilter(req.query, "status");
    const type = parseStringFilter(req.query, "type");
    if (!userId || !filters || status === null || type === null) {
        return invalidFilters(res, "Invalid transaction search filters.");
    }
    Object.assign(filters, { status, type });
    try {
        const [[rows], [countRows], [statusRows], [typeRows]] = await Promise.all([
            employeeQueries.getUserTransactions(db, userId, filters),
            employeeQueries.countUserTransactions(db, userId, filters),
            employeeQueries.getTransactionStatuses(db),
            employeeQueries.getTransactionTypes(db)
        ]);
        return res.json({
            transactions: serializeRows(rows, [
                "transactionId", "initiatedByUserId", "sourceAccountId", "destinationAccountId"
            ]),
            statuses: statusRows.map((row) => row.status),
            types: typeRows.map((row) => row.transactionType),
            pagination: paginationResponse(filters, countRows[0].total),
            filters
        });
    } catch (error) {
        console.error("Unable to load user transactions:", error.message);
        return res.status(500).json({ message: "Unable to load user transactions." });
    }
}

async function getTransactions(req, res) {
    const filters = parseCommonFilters(req.query, [
        "date_desc", "date_asc", "amount_desc", "amount_asc"
    ]);
    const status = parseStringFilter(req.query, "status");
    const type = parseStringFilter(req.query, "type");
    if (!filters || status === null || type === null) {
        return invalidFilters(res, "Invalid transaction search filters.");
    }
    Object.assign(filters, { status, type });
    try {
        const [[rows], [countRows], [statusRows], [typeRows]] = await Promise.all([
            employeeQueries.getTransactions(db, filters),
            employeeQueries.countTransactions(db, filters),
            employeeQueries.getTransactionStatuses(db),
            employeeQueries.getTransactionTypes(db)
        ]);
        return res.json({
            transactions: serializeRows(rows, [
                "transactionId", "initiatedByUserId", "sourceAccountId", "destinationAccountId"
            ]),
            statuses: statusRows.map((row) => row.status),
            types: typeRows.map((row) => row.transactionType),
            pagination: paginationResponse(filters, countRows[0].total),
            filters
        });
    } catch (error) {
        console.error("Unable to load employee transactions:", error.message);
        return res.status(500).json({ message: "Unable to load transactions." });
    }
}

async function getTransactionDetails(req, res) {
    const transactionId = parseId(req.params.transactionId);
    if (!transactionId) return invalidFilters(res, "Provide a valid transaction ID.");
    try {
        const [[transactions], [entries]] = await Promise.all([
            employeeQueries.getTransactionDetails(db, transactionId),
            employeeQueries.getTransactionEntries(db, transactionId)
        ]);
        if (transactions.length === 0) {
            return res.status(404).json({ message: "Transaction not found." });
        }
        return res.json({
            transaction: {
                ...serializeRows(transactions, [
                    "transactionId", "initiatedByUserId", "sourceAccountId", "destinationAccountId"
                ])[0],
                description: null,
                channel: null,
                failureReason: null,
                statusHistory: [],
                statusHistoryAvailable: false
            },
            entries: serializeRows(entries, ["entryId", "accountId", "userId"])
        });
    } catch (error) {
        console.error("Unable to load employee transaction details:", error.message);
        return res.status(500).json({ message: "Unable to load transaction details." });
    }
}

async function getAccounts(req, res) {
    const filters = parseCommonFilters(req.query, [
        "balance_desc", "balance_asc", "date_desc", "date_asc"
    ]);
    const status = parseStringFilter(req.query, "status");
    if (!filters || status === null) {
        return invalidFilters(res, "Invalid account search, sort, date, or status filters.");
    }
    Object.assign(filters, { status });
    try {
        const [[rows], [countRows], [statusRows]] = await Promise.all([
            employeeQueries.getAccounts(db, filters),
            employeeQueries.countAccounts(db, filters),
            employeeQueries.getAccountStatuses(db)
        ]);
        return res.json({
            accounts: serializeRows(rows, ["accountId", "userId"]),
            statuses: statusRows.map((row) => row.status),
            pagination: paginationResponse(filters, countRows[0].total),
            filters
        });
    } catch (error) {
        console.error("Unable to load employee accounts:", error.message);
        return res.status(500).json({ message: "Unable to load accounts." });
    }
}

async function getAccountDetails(req, res) {
    const accountId = parseId(req.params.accountId);
    if (!accountId) return invalidFilters(res, "Provide a valid account ID.");
    try {
        const [accounts] = await employeeQueries.getAccountDetails(db, accountId);
        if (accounts.length === 0) return res.status(404).json({ message: "Account not found." });
        return res.json({ account: serializeRows(accounts, ["accountId", "userId"])[0] });
    } catch (error) {
        console.error("Unable to load employee account details:", error.message);
        return res.status(500).json({ message: "Unable to load account details." });
    }
}

async function getAccountTransactions(req, res) {
    const accountId = parseId(req.params.accountId);
    const filters = parseCommonFilters(req.query, [
        "date_desc", "date_asc", "amount_desc", "amount_asc"
    ]);
    const status = parseStringFilter(req.query, "status");
    const type = parseStringFilter(req.query, "type");
    if (!accountId || !filters || status === null || type === null) {
        return invalidFilters(res, "Invalid account transaction filters.");
    }
    Object.assign(filters, { status, type });
    try {
        const [[rows], [countRows], [statusRows], [typeRows]] = await Promise.all([
            employeeQueries.getAccountTransactions(db, accountId, filters),
            employeeQueries.countAccountTransactions(db, accountId, filters),
            employeeQueries.getTransactionStatuses(db),
            employeeQueries.getTransactionTypes(db)
        ]);
        return res.json({
            transactions: serializeRows(rows, [
                "transactionId", "initiatedByUserId", "sourceAccountId", "destinationAccountId"
            ]),
            statuses: statusRows.map((row) => row.status),
            types: typeRows.map((row) => row.transactionType),
            pagination: paginationResponse(filters, countRows[0].total),
            filters
        });
    } catch (error) {
        console.error("Unable to load account transactions:", error.message);
        return res.status(500).json({ message: "Unable to load account transaction history." });
    }
}

async function getProfile(req, res) {
    try {
        const [rows] = await employeeQueries.getEmployeeProfile(db, req.user.userId);
        if (rows.length === 0) return res.status(404).json({ message: "Employee profile not found." });
        return res.json({ profile: serializeRows(rows, ["userId", "employeeId"])[0] });
    } catch (error) {
        console.error("Unable to load employee profile:", error.message);
        return res.status(500).json({ message: "Unable to load your profile." });
    }
}

async function globalSearch(req, res) {
    if (req.query.q !== undefined && typeof req.query.q !== "string") {
        return invalidFilters(res, "Search queries must be text.");
    }
    const query = req.query.q === undefined ? "" : req.query.q.trim();
    if (query.length > 100) return invalidFilters(res, "Search queries must be 100 characters or fewer.");
    if (query.length < 2) {
        return res.json({ users: [], accounts: [], transactions: [] });
    }
    try {
        const [[users], [accounts], [transactions]] = await Promise.all([
            employeeQueries.searchUsers(db, query),
            employeeQueries.searchAccounts(db, query),
            employeeQueries.searchTransactions(db, query)
        ]);
        return res.json({
            users: serializeRows(users, ["userId"]),
            accounts: serializeRows(accounts, ["accountId", "userId"]),
            transactions: serializeRows(transactions, [
                "transactionId", "initiatedByUserId", "sourceAccountId", "destinationAccountId"
            ])
        });
    } catch (error) {
        console.error("Unable to search employee records:", error.message);
        return res.status(500).json({ message: "Unable to search records." });
    }
}

module.exports = {
    getDashboard,
    getUsers,
    getUserDetails,
    getUserTransactions,
    getTransactions,
    getTransactionDetails,
    getAccounts,
    getAccountDetails,
    getAccountTransactions,
    getProfile,
    globalSearch
};

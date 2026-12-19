const bcrypt = require("bcryptjs");
const db = require("../config/db");
const operationsQueries = require("../queries/operationsQueries");

const accountStatuses = new Set(["ACTIVE", "FROZEN"]);
const sorts = new Set([
    "name_asc", "name_desc", "account_asc", "account_desc",
    "balance_desc", "balance_asc", "newest", "oldest"
]);

async function getCustomers(req, res) {
    const status = typeof req.query.status === "string"
        ? req.query.status.toUpperCase()
        : "ACTIVE";
    const search = typeof req.query.search === "string"
        ? req.query.search.trim()
        : "";
    const sort = typeof req.query.sort === "string"
        ? req.query.sort
        : "newest";

    if (!accountStatuses.has(status) || !sorts.has(sort) || search.length > 100) {
        return res.status(400).json({ message: "Invalid customer account filters." });
    }

    try {
        const [rows] = await operationsQueries.getCustomers(db, { status, search, sort });
        return res.json({
            users: rows.map((row) => ({
                ...row,
                userId: String(row.userId),
                accountId: String(row.accountId),
                balance: row.balance === null ? null : String(row.balance)
            })),
            filters: { status, search, sort }
        });
    } catch (error) {
        console.error("Unable to load customer accounts:", error.message);
        return res.status(500).json({ message: "Unable to load customer accounts." });
    }
}

async function getBranches(req, res) {
    try {
        const [rows] = await operationsQueries.getBranches(db);
        return res.json({
            branches: rows.map((row) => ({
                branchId: String(row.branchId),
                branchCode: row.branchCode,
                branchName: row.branchName
            }))
        });
    } catch (error) {
        console.error("Unable to load branches:", error.message);
        return res.status(500).json({ message: "Unable to load branches." });
    }
}

async function getEmployees(req, res) {
    try {
        const [rows] = await operationsQueries.getEmployees(db);
        return res.json({
            employees: rows.map((row) => ({
                ...row,
                employeeId: String(row.employeeId),
                userId: String(row.userId)
            }))
        });
    } catch (error) {
        console.error("Unable to load employees:", error.message);
        return res.status(500).json({ message: "Unable to load employees." });
    }
}

function validEmployeeInput(body) {
    if (!body || typeof body !== "object") return null;
    const requiredStrings = [
        "name", "fatherName", "email", "phoneNumber",
        "password", "gender", "employeeCode", "designation"
    ];
    if (requiredStrings.some((field) =>
        typeof body[field] !== "string" || !body[field].trim()
    )) {
        return null;
    }

    const employee = {
        name: body.name.trim(),
        fatherName: body.fatherName.trim(),
        email: body.email.trim().toLowerCase(),
        phoneNumber: body.phoneNumber.trim().replace(/[\s().-]/g, ""),
        password: body.password,
        gender: body.gender.trim(),
        employeeCode: body.employeeCode.trim(),
        designation: body.designation.trim(),
        branchId: null,
        hireDate: null
    };

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(employee.email)) return null;
    if (!/^\+?\d{7,15}$/.test(employee.phoneNumber)) return null;
    if (employee.password.length < 8) return null;

    if (body.branchId !== undefined && body.branchId !== null && body.branchId !== "") {
        const branchId = Number(body.branchId);
        if (!Number.isSafeInteger(branchId) || branchId <= 0) return null;
        employee.branchId = branchId;
    }

    if (typeof body.hireDate === "string" && body.hireDate) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(body.hireDate)) return null;
        const date = new Date(`${body.hireDate}T00:00:00Z`);
        if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== body.hireDate) {
            return null;
        }
        employee.hireDate = body.hireDate;
    } else if (body.hireDate !== undefined && body.hireDate !== null && body.hireDate !== "") {
        return null;
    }

    return employee;
}

async function createEmployee(req, res) {
    const employee = validEmployeeInput(req.body);
    if (!employee) {
        return res.status(400).json({
            message: "Provide valid employee details and a password of at least 8 characters."
        });
    }

    const nameParts = employee.name.split(/\s+/);
    employee.firstName = nameParts.shift();
    employee.lastName = nameParts.join(" ") || null;

    let connection;
    let transactionStarted = false;
    try {
        const [duplicates] = await operationsQueries.findEmployeeDuplicates(
            db,
            employee.email,
            employee.employeeCode
        );
        if (duplicates.length > 0) {
            return res.status(409).json({
                message: "An employee with this email or employee code already exists."
            });
        }

        if (employee.branchId !== null) {
            const [branches] = await operationsQueries.findBranch(db, employee.branchId);
            if (branches.length === 0) {
                return res.status(400).json({ message: "Choose a valid branch." });
            }
        }

        employee.passwordHash = await bcrypt.hash(employee.password, 12);
        connection = await db.getConnection();
        await connection.beginTransaction();
        transactionStarted = true;
        const [userResult] = await operationsQueries.createEmployeeUser(connection, employee);
        employee.userId = userResult.insertId;
        const [employeeResult] = await operationsQueries.createEmployeeRecord(connection, employee);
        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            message: "Employee created successfully.",
            employee: {
                employeeId: String(employeeResult.insertId),
                userId: String(employee.userId),
                name: employee.name,
                email: employee.email,
                phoneNumber: employee.phoneNumber,
                employeeCode: employee.employeeCode,
                designation: employee.designation,
                branchId: employee.branchId,
                hireDate: employee.hireDate,
                status: "ACTIVE"
            }
        });
    } catch (error) {
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Employee rollback failed:", rollbackError.message);
            }
        }
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "An employee with this email or employee code already exists."
            });
        }
        console.error("Unable to create employee:", error.message);
        return res.status(500).json({ message: "Unable to create employee." });
    } finally {
        if (connection) connection.release();
    }
}

async function updateAccountStatus(req, res) {
    const accountId = String(req.params.accountId || "");
    const status = req.body?.status;
    if (!/^\d+$/.test(accountId) || !accountStatuses.has(status)) {
        return res.status(400).json({ message: "Provide a valid account ID and status." });
    }
    try {
        await operationsQueries.setAccountStatus(db, accountId, status);
        return res.json({ message: "Account status updated.", status });
    } catch (error) {
        console.error("Unable to update account status:", error.message);
        return res.status(500).json({ message: "Unable to update account status." });
    }
}

async function updateEmployeeStatus(req, res) {
    const employeeId = String(req.params.employeeId || "");
    const status = req.body?.status;
    if (!/^\d+$/.test(employeeId) || !["ACTIVE", "TERMINATED"].includes(status)) {
        return res.status(400).json({ message: "Provide a valid employee ID and status." });
    }
    try {
        await operationsQueries.setEmployeeStatus(db, employeeId, status);
        return res.json({ message: "Employee status updated.", status });
    } catch (error) {
        console.error("Unable to update employee status:", error.message);
        return res.status(500).json({ message: "Unable to update employee status." });
    }
}

module.exports = {
    getCustomers,
    getBranches,
    getEmployees,
    createEmployee,
    updateAccountStatus,
    updateEmployeeStatus
};

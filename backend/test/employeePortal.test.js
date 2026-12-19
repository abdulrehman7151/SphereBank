const assert = require("node:assert/strict");
const { test } = require("node:test");
const jwt = require("jsonwebtoken");

let queryHandler;
const mockDb = {
    query: async (sql, values) => queryHandler(sql, values)
};
const dbPath = require.resolve("../config/db");
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: mockDb
};
process.env.JWT_SECRET = "employee-portal-test-secret";

const employeeController = require("../controllers/employeeController");
const authenticate = require("../middleware/authMiddleware");
const requireRole = authenticate.requireRole;
const employeeRoutes = require("../routes/employeeRoutes");

function response() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

test("employee dashboard APIs require a current employee database role", async () => {
    const roles = new Map([
        ["1", "employee"],
        ["2", "user"],
        ["3", "admin"]
    ]);
    queryHandler = async (_sql, values) => [[{
        role: roles.get(String(values[0])),
        status: "ACTIVE"
    }], []];

    for (const [userId, expectedStatus] of [["1", 200], ["2", 403], ["3", 403]]) {
        const req = {
            headers: {
                authorization: `Bearer ${jwt.sign(
                    { userId, role: roles.get(userId) },
                    process.env.JWT_SECRET
                )}`
            }
        };
        const res = response();
        let nextCalled = false;
        await authenticate(req, res, () => {
            requireRole("employee")(req, res, () => {
                nextCalled = true;
            });
        });
        assert.equal(res.statusCode, expectedStatus);
        assert.equal(nextCalled, expectedStatus === 200);
    }
});

test("employee tokens cannot enter admin-only routes and stale token roles are rejected", async () => {
    queryHandler = async (_sql, values) => [[{
        role: String(values[0]) === "8" ? "employee" : "user",
        status: "ACTIVE"
    }], []];

    const employeeReq = {
        headers: {
            authorization: `Bearer ${jwt.sign({ userId: "8", role: "employee" }, process.env.JWT_SECRET)}`
        }
    };
    const employeeRes = response();
    await authenticate(employeeReq, employeeRes, () => {
        requireRole("admin")(employeeReq, employeeRes, () => {});
    });
    assert.equal(employeeRes.statusCode, 403);

    const staleReq = {
        headers: {
            authorization: `Bearer ${jwt.sign({ userId: "9", role: "employee" }, process.env.JWT_SECRET)}`
        }
    };
    const staleRes = response();
    let nextCalled = false;
    await authenticate(staleReq, staleRes, () => {
        nextCalled = true;
    });
    assert.equal(staleRes.statusCode, 403);
    assert.equal(nextCalled, false);
});

test("employee API exposes only GET routes", () => {
    const methods = employeeRoutes.stack
        .filter((layer) => layer.route)
        .flatMap((layer) => Object.keys(layer.route.methods));
    assert.ok(methods.length > 0);
    assert.deepEqual([...new Set(methods)], ["get"]);
});

test("user pagination rejects out-of-range values before querying", async () => {
    let queried = false;
    queryHandler = async () => {
        queried = true;
        return [[], []];
    };
    const res = response();

    await employeeController.getUsers({ query: { pageSize: "101" } }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(queried, false);
});

test("employee filters reject array parameters instead of silently ignoring them", async () => {
    let queried = false;
    queryHandler = async () => {
        queried = true;
        return [[], []];
    };
    const res = response();

    await employeeController.getTransactions({
        query: { status: ["COMPLETED"] }
    }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(queried, false);
});

test("account detail responses mask the account number", async () => {
    queryHandler = async () => [[{
        accountId: 7,
        accountNumber: "BANK-ACCOUNT-9876",
        userId: 14,
        accountHolder: "Customer"
    }], []];
    const res = response();

    await employeeController.getAccountDetails({ params: { accountId: "7" } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.account.accountNumber, "•••• 9876");
    assert.equal(res.body.account.accountId, "7");
});

test("transaction filters use bound parameters and return observed status values", async () => {
    const calls = [];
    queryHandler = async (sql, values) => {
        calls.push({ sql, values });
        if (sql.includes("COUNT(*) AS total")) return [[{ total: 1 }], []];
        if (sql.includes("SELECT DISTINCT status")) {
            return [[{ status: "COMPLETED" }, { status: "REVERSED" }], []];
        }
        if (sql.includes("SELECT DISTINCT transaction_type")) {
            return [[{ transactionType: "TRANSFER" }], []];
        }
        return [[{
            transactionId: 55,
            referenceNumber: "REF-55",
            transactionType: "TRANSFER",
            amount: "12.00",
            status: "COMPLETED",
            sourceAccountNumber: "ACCOUNT-1234",
            destinationAccountNumber: "ACCOUNT-5678"
        }], []];
    };
    const res = response();

    await employeeController.getTransactions({
        query: {
            search: "REF-",
            status: "COMPLETED",
            type: "TRANSFER",
            page: "1",
            pageSize: "10"
        }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.statuses, ["COMPLETED", "REVERSED"]);
    assert.deepEqual(res.body.types, ["TRANSFER"]);
    assert.equal(res.body.transactions[0].sourceAccountNumber, "•••• 1234");
    assert.equal(res.body.transactions[0].destinationAccountNumber, "•••• 5678");
    const listQuery = calls.find(({ sql }) => sql.includes("tx.reference_number LIKE"));
    assert.ok(listQuery);
    assert.ok(listQuery.values.includes("%REF-%"));
    assert.ok(listQuery.values.includes("COMPLETED"));
    assert.ok(listQuery.values.includes("TRANSFER"));
    assert.ok(!listQuery.sql.includes("REF-"));
});

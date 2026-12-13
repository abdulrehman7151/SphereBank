const assert = require("node:assert/strict");
const { test } = require("node:test");

const statements = [];
let committed = false;
let rolledBack = false;
let connectionRequested = false;
let failAccountCreation = false;

const connection = {
    beginTransaction: async () => {},
    commit: async () => {
        committed = true;
    },
    rollback: async () => {
        rolledBack = true;
    },
    release: () => {},
    query: async (sql, values) => {
        statements.push({ sql, values });
        if (sql.includes("INSERT INTO users")) return [{ insertId: "42" }, []];
        if (sql.includes("INSERT INTO customers")) return [{ insertId: "24" }, []];
        if (sql.includes("INSERT INTO accounts")) {
            if (failAccountCreation) throw new Error("Account insert failed");
            return [{ insertId: "88" }, []];
        }
        throw new Error(`Unexpected SQL in test: ${sql}`);
    }
};

const dbPath = require.resolve("../config/db");
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: {
        getConnection: async () => {
            connectionRequested = true;
            return connection;
        }
    }
};
process.env.JWT_SECRET = "test-signup-secret";

const { signup } = require("../controllers/authController");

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

test("signup uses the normalized phone as the new account number", async () => {
    statements.length = 0;
    committed = false;
    rolledBack = false;
    connectionRequested = false;
    const res = response();

    await signup(
        {
            body: {
                name: "Account Holder",
                fatherName: "Parent Name",
                email: "holder@example.com",
                phoneNumber: "+92 (300) 123-4567",
                password: "secure-password",
                gender: "prefer_not_to_say"
            }
        },
        res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.user.phoneNumber, "+923001234567");
    assert.equal(statements.length, 3);
    assert.equal(statements[0].values[3], "+923001234567");
    assert.deepEqual(statements[2].values, ["+923001234567", "24"]);
    assert.equal(committed, true);
    assert.equal(rolledBack, false);
});

test("signup rejects malformed phone numbers before opening a transaction", async () => {
    connectionRequested = false;
    const res = response();

    await signup(
        {
            body: {
                name: "Account Holder",
                fatherName: "Parent Name",
                email: "holder@example.com",
                phoneNumber: "not-a-phone",
                password: "secure-password",
                gender: "prefer_not_to_say"
            }
        },
        res
    );

    assert.equal(res.statusCode, 400);
    assert.equal(connectionRequested, false);
});

test("signup rolls back user and customer when account creation fails", async () => {
    statements.length = 0;
    committed = false;
    rolledBack = false;
    failAccountCreation = true;
    const res = response();

    await signup(
        {
            body: {
                name: "Account Holder",
                fatherName: "Parent Name",
                email: "holder@example.com",
                phoneNumber: "+923001234567",
                password: "secure-password",
                gender: "prefer_not_to_say"
            }
        },
        res
    );

    failAccountCreation = false;
    assert.equal(res.statusCode, 500);
    assert.equal(committed, false);
    assert.equal(rolledBack, true);
});

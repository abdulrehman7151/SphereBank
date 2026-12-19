const assert = require("node:assert/strict");
const { test } = require("node:test");

let queryHandler;
const connection = {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    query: async (sql, values) => queryHandler(sql, values)
};
const mockDb = {
    query: async (sql, values) => queryHandler(sql, values),
    getConnection: async () => connection
};
const dbPath = require.resolve("../config/db");
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: mockDb
};

const {
    applyForLoan,
    payLoan
} = require("../controllers/loanController");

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

function account(overrides = {}) {
    return {
        accountId: "20",
        accountNumber: "BS-ACCOUNT-0020",
        currency: "PKR",
        balance: "1000000.00",
        status: "ACTIVE",
        ...overrides
    };
}

test("loan application rejects frozen accounts", async () => {
    queryHandler = async (sql) => {
        if (sql.includes("FROM accounts")) return [[account({ status: "FROZEN" })], []];
        throw new Error(`Unexpected SQL in test: ${sql}`);
    };
    const res = response();

    await applyForLoan(
        { user: { userId: "42" }, body: { amount: "100000.00" } },
        res
    );

    assert.equal(res.statusCode, 403);
    assert.match(res.body.message, /active and not frozen/);
});

test("loan application requires balance strictly greater than 100,000 PKR", async () => {
    queryHandler = async (sql) => {
        if (sql.includes("FROM accounts")) return [[account({ balance: "100000.00" })], []];
        throw new Error(`Unexpected SQL in test: ${sql}`);
    };
    const res = response();

    await applyForLoan(
        { user: { userId: "42" }, body: { amount: "1.00" } },
        res
    );

    assert.equal(res.statusCode, 403);
    assert.match(res.body.message, /greater than PKR 100,000/);
});

test("eligible applicant can request up to 1.5 times a one-million balance", async () => {
    let applicationValues;
    queryHandler = async (sql, values) => {
        if (sql.includes("FROM accounts")) return [[account()], []];
        if (sql.includes("FROM loans") && sql.includes("status IN")) return [[], []];
        if (sql.includes("INSERT INTO loans")) {
            applicationValues = values;
            return [{ insertId: "91" }, []];
        }
        throw new Error(`Unexpected SQL in test: ${sql}`);
    };
    const res = response();

    await applyForLoan(
        { user: { userId: "42" }, body: { amount: "1500000.00" } },
        res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.loan.status, "PENDING");
    assert.equal(res.body.loan.interestRate, 2.5);
    assert.deepEqual(applicationValues, ["42", "1500000.00"]);
});

test("loan application rejects requests above the calculated maximum", async () => {
    queryHandler = async (sql) => {
        if (sql.includes("FROM accounts")) return [[account()], []];
        if (sql.includes("FROM loans") && sql.includes("status IN")) return [[], []];
        throw new Error(`Unexpected SQL in test: ${sql}`);
    };
    const res = response();

    await applyForLoan(
        { user: { userId: "42" }, body: { amount: "1500000.01" } },
        res
    );

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.maximumLoanAmount, "1500000.00");
});

for (const [balance, requestedAmount, expectedMaximum] of [
    ["1000000.01", "2000000.02", "2000000.02"],
    ["5000000.00", "15000000.00", "15000000.00"]
]) {
    test(`loan maximum uses the correct multiplier for a balance of ${balance}`, async () => {
        queryHandler = async (sql) => {
            if (sql.includes("FROM accounts")) return [[account({ balance })], []];
            if (sql.includes("FROM loans") && sql.includes("status IN")) return [[], []];
            if (sql.includes("INSERT INTO loans")) return [{ insertId: "92" }, []];
            throw new Error(`Unexpected SQL in test: ${sql}`);
        };
        const res = response();

        await applyForLoan(
            { user: { userId: "42" }, body: { amount: requestedAmount } },
            res
        );

        assert.equal(res.statusCode, 201);
        assert.equal(res.body.loan.principalAmount, expectedMaximum);
    });
}

test("applicant cannot create another loan while an application is pending", async () => {
    queryHandler = async (sql) => {
        if (sql.includes("FROM accounts")) return [[account()], []];
        if (sql.includes("FROM loans") && sql.includes("status IN")) {
            return [[{ loanId: "91", status: "PENDING" }], []];
        }
        throw new Error(`Unexpected SQL in test: ${sql}`);
    };
    const res = response();

    await applyForLoan(
        { user: { userId: "42" }, body: { amount: "1000.00" } },
        res
    );

    assert.equal(res.statusCode, 409);
    assert.match(res.body.message, /pending or unpaid loan/);
});

test("pay loan deducts the full payoff only when requested", async () => {
    const entries = [];
    let deductedAmount;
    queryHandler = async (sql, values) => {
        if (sql.includes("FROM accounts")) return [[account({ balance: "200000.00" })], []];
        if (sql.includes("status = 'APPROVED'") && sql.includes("FOR UPDATE")) {
            return [[{
                loanId: "91",
                principalAmount: "100000.00",
                interestRate: "2.50",
                status: "APPROVED",
                monthsElapsed: 2
            }], []];
        }
        if (sql.includes("SET current_balance = current_balance - ?")) {
            deductedAmount = values[0];
            return [{ affectedRows: 1 }, []];
        }
        if (sql.includes("INSERT INTO transactions")) return [{ insertId: "702" }, []];
        if (sql.includes("INSERT INTO transaction_entries")) {
            entries.push(values);
            return [{ affectedRows: 1 }, []];
        }
        if (sql.includes("SET status = 'PAID'")) return [{ affectedRows: 1 }, []];
        throw new Error(`Unexpected SQL in test: ${sql}`);
    };
    const res = response();

    await payLoan({ user: { userId: "42" } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.loan.paidAmount, "105000.00");
    assert.equal(deductedAmount, "105000.00");
    assert.equal(entries.length, 1);
    assert.equal(entries[0][2], "DEBIT");
});

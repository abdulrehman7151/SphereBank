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
    getMyAccount,
    getRecentActivity,
    getTransactionHistory,
    getBeneficiaries,
    addBeneficiary,
    previewTransfer,
    sendTransfer
} = require("../controllers/bankingController");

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

const sender = {
    accountId: "10",
    accountNumber: "BS-SENDER-1234",
    currency: "PKR",
    balance: "1000.00",
    status: "ACTIVE",
    userId: "1",
    accountHolder: "Sender Person",
    userStatus: "ACTIVE"
};

const recipient = {
    accountId: "20",
    accountNumber: "BS-RECIPIENT-5678",
    currency: "PKR",
    balance: "50.00",
    status: "ACTIVE",
    userId: "2",
    accountHolder: "Recipient Person",
    userStatus: "ACTIVE"
};

function configureTransferQueries({
    recipientFound = true,
    entries = [],
    beneficiaries = [],
    recipientMatches = null
} = {}) {
    queryHandler = async (sql, values) => {
        if (sql.includes("WHERE a.user_id = ?")) return [[sender], []];
        if (sql.includes("WHERE a.account_number IN (")) {
            if (recipientMatches) return [recipientMatches, []];
            return [recipientFound ? [recipient] : [], []];
        }
        if (sql.includes("WHERE a.account_id IN")) return [[sender, recipient], []];
        if (sql.startsWith("UPDATE accounts")) return [{ affectedRows: 1 }, []];
        if (sql.includes("INSERT INTO transactions")) return [{ insertId: "77" }, []];
        if (sql.includes("SELECT created_at AS createdAt")) {
            return [[{ createdAt: new Date("2026-12-13T12:00:00.000Z") }], []];
        }
        if (sql.includes("INSERT INTO transaction_entries")) {
            entries.push(values);
            return [{ affectedRows: 1 }, []];
        }
        if (sql.includes("INSERT INTO beneficiaries")) {
            beneficiaries.push(values);
            return [{ insertId: "6", affectedRows: 1 }, []];
        }
        throw new Error(`Unexpected SQL in test: ${sql}`);
    };
}

test("my-account returns the authenticated user's profile and linked account", async () => {
    const accountRow = {
        userId: "42",
        name: "Account Holder",
        fatherName: "Parent Name",
        email: "holder@example.com",
        phoneNumber: "5550100",
        gender: "prefer_not_to_say",
        role: "user",
        userStatus: "ACTIVE",
        userCreatedAt: new Date("2026-01-01T00:00:00.000Z"),
        kycStatus: "VERIFIED",
        accountId: "88",
        accountNumber: "BS-ACCOUNT-0088",
        currency: "PKR",
        balance: "1250.00",
        accountStatus: "ACTIVE",
        openedAt: new Date("2026-01-02T00:00:00.000Z"),
        branchCode: "001",
        branchName: "Main Branch",
        branchAddress: "1 Main Street"
    };
    queryHandler = async (sql, values) => {
        assert.equal(typeof sql, "string");
        assert.match(sql, /FROM users u/);
        assert.doesNotMatch(sql, /account_types|account_type_id/);
        assert.deepEqual(values, ["42"]);
        return [[accountRow], []];
    };
    const res = response();

    await getMyAccount({ user: { userId: "42" } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.profile.name, "Account Holder");
    assert.equal(res.body.account.accountNumber, "BS-ACCOUNT-0088");
    assert.equal(res.body.account.balance, "1250.00");
    assert.equal("accountType" in res.body.account, false);
});

test("recent activity returns ledger rows for the authenticated user", async () => {
    const activityRow = {
        entryId: 51,
        referenceNumber: "BS-REFERENCE-51",
        transactionType: "TRANSFER",
        status: "COMPLETED",
        createdAt: new Date("2026-12-13T12:00:00.000Z"),
        entryType: "DEBIT",
        amount: "20.00",
        currency: "PKR",
        counterpartyName: "Recipient Person"
    };
    queryHandler = async (sql, values) => {
        assert.match(sql, /FROM transaction_entries te/);
        assert.match(sql, /WHERE a\.user_id = \?/);
        assert.deepEqual(values, ["42"]);
        return [[activityRow], []];
    };
    const res = response();

    await getRecentActivity({ user: { userId: "42" } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.activity.length, 1);
    assert.equal(res.body.activity[0].entryId, "51");
    assert.equal(res.body.activity[0].amount, "20.00");
    assert.equal(res.body.activity[0].counterpartyName, "Recipient Person");
});

for (const [period, dateFilter] of [
    ["daily", /tx\.created_at >= CURRENT_DATE/],
    ["monthly", /DATE_FORMAT\(CURRENT_DATE, '%Y-%m-01'\)/],
    ["yearly", /MAKEDATE\(YEAR\(CURRENT_DATE\), 1\)/]
]) {
    test(`transaction history filters the authenticated user's entries by ${period}`, async () => {
        queryHandler = async (sql, values) => {
            assert.match(sql, /FROM transaction_entries te/);
            assert.match(sql, /WHERE a\.user_id = \?/);
            assert.match(sql, dateFilter);
            assert.doesNotMatch(sql, /LIMIT 8/);
            assert.deepEqual(values, ["42"]);
            return [[{
                entryId: 52,
                amount: "12.50"
            }], []];
        };
        const res = response();

        await getTransactionHistory({
            user: { userId: "42" },
            query: { period }
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.activity[0].entryId, "52");
        assert.equal(res.body.activity[0].amount, "12.50");
    });
}

test("transaction history rejects unsupported periods", async () => {
    queryHandler = async () => {
        throw new Error("The database should not be queried.");
    };
    const res = response();

    await getTransactionHistory({
        user: { userId: "42" },
        query: { period: "weekly" }
    }, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /daily, monthly, or yearly/);
});

test("beneficiaries only returns recipients saved by the authenticated user", async () => {
    queryHandler = async (sql, values) => {
        assert.match(sql, /FROM beneficiaries b/);
        assert.match(sql, /WHERE b\.user_id = \?/);
        assert.deepEqual(values, ["42"]);
        return [[{
            beneficiaryId: "4",
            accountNumber: "BS-RECIPIENT-5678",
            name: "Recipient Person",
            accountHolderName: "Recipient Person"
        }], []];
    };
    const res = response();

    await getBeneficiaries({ user: { userId: "42" } }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.beneficiaries, [{
        beneficiaryId: "4",
        accountNumber: "BS-RECIPIENT-5678",
        name: "Recipient Person",
        accountHolderName: "Recipient Person"
    }]);
});

test("new beneficiary saves the custom label against a verified account", async () => {
    const savedBeneficiaries = [];
    configureTransferQueries({ beneficiaries: savedBeneficiaries });
    const res = response();

    await addBeneficiary(
        {
            user: { userId: "1" },
            body: {
                accountNumber: recipient.accountNumber,
                name: "Family account"
            }
        },
        res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.beneficiary.accountNumber, recipient.accountNumber);
    assert.equal(res.body.beneficiary.name, "Family account");
    assert.equal(res.body.beneficiary.accountHolderName, recipient.accountHolder);
    assert.deepEqual(savedBeneficiaries, [["1", recipient.accountId, "Family account"]]);
});

test("preview reports a clear not-found error for unknown account numbers", async () => {
    configureTransferQueries({ recipientFound: false });
    const res = response();

    await previewTransfer(
        {
            user: { userId: "1" },
            body: { recipientAccountNumber: "BS-MISSING-0000", amount: "20.00" }
        },
        res
    );

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.message, "Account does not exist.");
});

test("preview returns canonical from and to details for a valid account", async () => {
    configureTransferQueries();
    const res = response();

    await previewTransfer(
        {
            user: { userId: "1" },
            body: { recipientAccountNumber: recipient.accountNumber, amount: "20.00" }
        },
        res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.payment.from.name, sender.accountHolder);
    assert.equal(res.body.payment.from.accountNumber, sender.accountNumber);
    assert.equal(res.body.payment.to.name, recipient.accountHolder);
    assert.equal(res.body.payment.to.accountNumber, recipient.accountNumber);
    assert.equal(res.body.payment.amount, "20.00");
    assert.equal(res.body.payment.currency, "PKR");
    assert.equal("accountType" in res.body.payment.from, false);
    assert.equal("accountType" in res.body.payment.to, false);
});

test("preview rejects ambiguous accounts matching alternate mobile formats", async () => {
    configureTransferQueries({
        recipientMatches: [
            recipient,
            { ...recipient, accountId: "21", accountNumber: "03001234567" }
        ]
    });
    const res = response();

    await previewTransfer(
        {
            user: { userId: "1" },
            body: { recipientAccountNumber: "+923001234567", amount: "20.00" }
        },
        res
    );

    assert.equal(res.statusCode, 409);
    assert.match(res.body.message, /More than one account matches/);
});

test("send posts one double-entry transfer and reports the database time", async () => {
    const entries = [];
    let committed = false;
    let rolledBack = false;
    connection.commit = async () => {
        committed = true;
    };
    connection.rollback = async () => {
        rolledBack = true;
    };
    configureTransferQueries({ entries });
    const res = response();

    await sendTransfer(
        {
            user: { userId: "1" },
            body: { recipientAccountNumber: recipient.accountNumber, amount: "20.00" }
        },
        res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.transfer.status, "COMPLETED");
    assert.ok(res.body.transfer.createdAt);
    assert.equal(entries.length, 2);
    assert.equal(entries[0][2], "DEBIT");
    assert.equal(entries[1][2], "CREDIT");
    assert.equal(committed, true);
    assert.equal(rolledBack, false);
});

test("send saves the recipient as a beneficiary in the transfer transaction", async () => {
    const entries = [];
    const beneficiaries = [];
    let committed = false;
    connection.commit = async () => {
        committed = true;
    };
    configureTransferQueries({ entries, beneficiaries });
    const res = response();

    await sendTransfer(
        {
            user: { userId: "1" },
            body: {
                recipientAccountNumber: recipient.accountNumber,
                amount: "20.00",
                saveBeneficiary: true
            }
        },
        res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.transfer.beneficiarySaved, true);
    assert.deepEqual(beneficiaries, [["1", recipient.accountId, null]]);
    assert.equal(committed, true);
});

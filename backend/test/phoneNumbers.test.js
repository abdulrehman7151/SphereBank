const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
    accountNumberCandidates,
    normalizePhoneNumber
} = require("../utils/phoneNumbers");

const expectedAccountNumber = "+923001234567";
const expectedCandidates = [
    "+923001234567",
    "923001234567",
    "03001234567"
];

test("Pakistani mobile formats normalize to one signup account number", () => {
    for (const phoneNumber of [
        "+92 300 1234567",
        "923001234567",
        "0300-1234567",
        "3001234567"
    ]) {
        assert.equal(normalizePhoneNumber(phoneNumber), expectedAccountNumber);
    }
});

test("recipient lookup checks all Pakistani mobile account-number formats", () => {
    for (const phoneNumber of expectedCandidates) {
        assert.deepEqual(accountNumberCandidates(phoneNumber), expectedCandidates);
    }
});

test("non-phone account numbers remain exact-match lookups", () => {
    assert.deepEqual(accountNumberCandidates("BS-ACCOUNT-1234"), ["BS-ACCOUNT-1234"]);
});

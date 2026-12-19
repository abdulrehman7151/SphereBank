function compactPhoneNumber(value) {
    return value.trim().replace(/[\s().-]/g, "");
}

function normalizePhoneNumber(value) {
    const compact = compactPhoneNumber(value);
    const internationalMatch = compact.match(/^\+?92(3\d{9})$/);
    if (internationalMatch) return `+92${internationalMatch[1]}`;

    const localMatch = compact.match(/^0(3\d{9})$/);
    if (localMatch) return `+92${localMatch[1]}`;

    const nationalMatch = compact.match(/^(3\d{9})$/);
    if (nationalMatch) return `+92${nationalMatch[1]}`;

    return compact;
}

function accountNumberCandidates(value) {
    const normalized = normalizePhoneNumber(value);
    const match = normalized.match(/^\+92(3\d{9})$/);
    if (!match) return [value.trim()];

    const nationalNumber = match[1];
    return [`+92${nationalNumber}`, `92${nationalNumber}`, `0${nationalNumber}`];
}

module.exports = {
    accountNumberCandidates,
    compactPhoneNumber,
    normalizePhoneNumber
};

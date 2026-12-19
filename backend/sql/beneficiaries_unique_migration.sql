-- Run once to prevent duplicate saved recipients for the same user.
ALTER TABLE beneficiaries
    ADD UNIQUE KEY uq_beneficiary_user_account (user_id, beneficiary_account_id);

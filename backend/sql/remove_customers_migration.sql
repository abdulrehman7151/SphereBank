-- Run once to replace customer_id relationships with direct user_id relationships.
-- Customer KYC and national ID data are copied to users before customers is dropped.

ALTER TABLE users
    ADD COLUMN first_name VARCHAR(100) NULL,
    ADD COLUMN last_name VARCHAR(100) NULL,
    ADD COLUMN national_id VARCHAR(100) NULL,
    ADD COLUMN kyc_status VARCHAR(50) NULL;

UPDATE users
SET kyc_status = 'PENDING'
WHERE kyc_status IS NULL;

UPDATE users u
JOIN customers c ON c.user_id = u.user_id
SET u.first_name = COALESCE(u.first_name, c.first_name),
    u.last_name = COALESCE(u.last_name, c.last_name),
    u.national_id = COALESCE(u.national_id, c.national_id),
    u.kyc_status = COALESCE(c.kyc_status, u.kyc_status, 'PENDING');

ALTER TABLE users
    MODIFY kyc_status VARCHAR(50) NOT NULL DEFAULT 'PENDING';

ALTER TABLE accounts
    ADD COLUMN user_id BIGINT NULL;
UPDATE accounts a
JOIN customers c ON c.customer_id = a.customer_id
SET a.user_id = c.user_id;
ALTER TABLE accounts
    DROP FOREIGN KEY fk_accounts_customer,
    DROP INDEX uq_accounts_customer,
    DROP COLUMN customer_id,
    ADD UNIQUE KEY uq_accounts_user (user_id),
    ADD CONSTRAINT fk_accounts_user
        FOREIGN KEY (user_id) REFERENCES users(user_id);

ALTER TABLE beneficiaries
    ADD COLUMN user_id BIGINT NULL;
UPDATE beneficiaries b
JOIN customers c ON c.customer_id = b.customer_id
SET b.user_id = c.user_id;
ALTER TABLE beneficiaries
    DROP FOREIGN KEY fk_beneficiary_customer,
    DROP COLUMN customer_id,
    ADD KEY idx_beneficiaries_user (user_id),
    ADD CONSTRAINT fk_beneficiaries_user
        FOREIGN KEY (user_id) REFERENCES users(user_id);

ALTER TABLE loans
    ADD COLUMN user_id BIGINT NULL;
UPDATE loans l
JOIN customers c ON c.customer_id = l.customer_id
SET l.user_id = c.user_id;
ALTER TABLE loans
    DROP FOREIGN KEY fk_loans_customer,
    DROP COLUMN customer_id,
    ADD KEY idx_loans_user (user_id),
    ADD CONSTRAINT fk_loans_user
        FOREIGN KEY (user_id) REFERENCES users(user_id);

ALTER TABLE disputes
    ADD COLUMN user_id BIGINT NULL;
UPDATE disputes d
JOIN customers c ON c.customer_id = d.customer_id
SET d.user_id = c.user_id;
ALTER TABLE disputes
    DROP FOREIGN KEY fk_disputes_customer,
    DROP COLUMN customer_id,
    ADD KEY idx_disputes_user (user_id),
    ADD CONSTRAINT fk_disputes_user
        FOREIGN KEY (user_id) REFERENCES users(user_id);

DROP TABLE customers;

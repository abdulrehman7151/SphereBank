-- Run once on existing databases before deploying phone-based account signup.
ALTER TABLE users
    ADD COLUMN phone_number VARCHAR(30) NULL,
    ADD UNIQUE KEY uq_users_phone_number (phone_number);

ALTER TABLE accounts
    ADD UNIQUE KEY uq_accounts_customer (customer_id);

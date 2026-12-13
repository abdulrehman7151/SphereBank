-- Run once on the existing database to update users for signup and login.
-- Existing full_name and email_phone values are copied into the new columns.

ALTER TABLE users
    ADD COLUMN name VARCHAR(150) NULL,
    ADD COLUMN father_name VARCHAR(150) NULL,
    ADD COLUMN email VARCHAR(191) NULL,
    ADD COLUMN gender VARCHAR(30) NULL,
    ADD COLUMN role VARCHAR(50) NOT NULL DEFAULT 'user',
    ADD COLUMN status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE';

UPDATE users
SET name = COALESCE(name, full_name),
    email = COALESCE(email, email_phone),
    father_name = COALESCE(father_name, ''),
    gender = COALESCE(gender, 'prefer_not_to_say');

ALTER TABLE users
    MODIFY name VARCHAR(150) NOT NULL,
    MODIFY father_name VARCHAR(150) NOT NULL,
    MODIFY email VARCHAR(191) NOT NULL,
    MODIFY gender VARCHAR(30) NOT NULL,
    MODIFY email_phone VARCHAR(191) NULL,
    ADD UNIQUE KEY uq_users_email (email);

-- BankSphere tables based on the project ERD
-- Run this script in the selected MySQL database.

CREATE TABLE IF NOT EXISTS roles (
    role_id INT PRIMARY KEY,
    role_name VARCHAR(100),
    description VARCHAR(255),
    created_at DATETIME
);

CREATE TABLE IF NOT EXISTS users (
    user_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,
    father_name VARCHAR(150) NOT NULL,
    email VARCHAR(191) NOT NULL UNIQUE,
    phone_number VARCHAR(30) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    gender VARCHAR(30) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'user',
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id BIGINT,
    role_id INT,
    assigned_at DATETIME,
    PRIMARY KEY (user_id, role_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (role_id) REFERENCES roles(role_id)
);

CREATE TABLE IF NOT EXISTS user_sessions (
    session_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT,
    device_name VARCHAR(150),
    ip_address VARCHAR(50),
    expires_at DATETIME,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS branches (
    branch_id INT PRIMARY KEY,
    branch_code VARCHAR(30),
    branch_name VARCHAR(150),
    address VARCHAR(255),
    manager_employee_id BIGINT,
    created_at DATETIME
);

CREATE TABLE IF NOT EXISTS employees (
    employee_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT UNIQUE,
    branch_id INT,
    employee_code VARCHAR(50),
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    designation VARCHAR(100),
    hire_date DATE,
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (branch_id) REFERENCES branches(branch_id)
);

CREATE TABLE IF NOT EXISTS customers (
    customer_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT UNIQUE,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    national_id VARCHAR(100),
    kyc_status VARCHAR(50),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS beneficiaries (
    beneficiary_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    customer_id BIGINT,
    beneficiary_account_id BIGINT,
    nickname VARCHAR(100),
    created_at DATETIME,
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
);

CREATE TABLE IF NOT EXISTS account_types (
    account_type_id INT PRIMARY KEY,
    type_code VARCHAR(30),
    type_name VARCHAR(100),
    interest_rate_pa DECIMAL(8, 3),
    daily_limit DECIMAL(18, 2)
);

CREATE TABLE IF NOT EXISTS accounts (
    account_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    account_number VARCHAR(50) UNIQUE,
    customer_id BIGINT UNIQUE,
    branch_id INT,
    account_type_id INT,
    currency CHAR(3),
    current_balance DECIMAL(18, 2),
    status VARCHAR(50),
    opened_at DATETIME,
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    FOREIGN KEY (branch_id) REFERENCES branches(branch_id),
    FOREIGN KEY (account_type_id) REFERENCES account_types(account_type_id)
);

CREATE TABLE IF NOT EXISTS account_restrictions (
    restriction_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    account_id BIGINT,
    restriction_type VARCHAR(100),
    reason VARCHAR(255),
    applied_at DATETIME,
    FOREIGN KEY (account_id) REFERENCES accounts(account_id)
);

CREATE TABLE IF NOT EXISTS transactions (
    transaction_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    reference_number VARCHAR(100) UNIQUE,
    transaction_type VARCHAR(100),
    total_amount DECIMAL(18, 2),
    currency CHAR(3),
    status VARCHAR(50),
    initiated_by_user BIGINT,
    created_at DATETIME,
    FOREIGN KEY (initiated_by_user) REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS transaction_entries (
    entry_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    transaction_id BIGINT,
    account_id BIGINT,
    entry_type VARCHAR(50),
    amount DECIMAL(18, 2),
    balance_after DECIMAL(18, 2),
    FOREIGN KEY (transaction_id) REFERENCES transactions(transaction_id),
    FOREIGN KEY (account_id) REFERENCES accounts(account_id)
);

CREATE TABLE IF NOT EXISTS scheduled_payments (
    scheduled_payment_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    source_account_id BIGINT,
    destination_account_id BIGINT,
    amount DECIMAL(18, 2),
    frequency VARCHAR(50),
    next_run_date DATE,
    status VARCHAR(50),
    FOREIGN KEY (source_account_id) REFERENCES accounts(account_id),
    FOREIGN KEY (destination_account_id) REFERENCES accounts(account_id)
);

CREATE TABLE IF NOT EXISTS loans (
    loan_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    customer_id BIGINT,
    approved_by_employee_id BIGINT,
    loan_type VARCHAR(100),
    principal_amount DECIMAL(18, 2),
    term_months INT,
    status VARCHAR(50),
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    FOREIGN KEY (approved_by_employee_id) REFERENCES employees(employee_id)
);

CREATE TABLE IF NOT EXISTS loan_repayments (
    repayment_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    loan_id BIGINT,
    installment_number INT,
    due_date DATE,
    amount_due DECIMAL(18, 2),
    status VARCHAR(50),
    paid_at DATETIME,
    FOREIGN KEY (loan_id) REFERENCES loans(loan_id)
);

CREATE TABLE IF NOT EXISTS disputes (
    dispute_id BIGINT PRIMARY KEY AUTO_INCREMENT,
    transaction_id BIGINT,
    customer_id BIGINT,
    reason_category VARCHAR(100),
    description TEXT,
    status VARCHAR(50),
    created_at DATETIME,
    FOREIGN KEY (transaction_id) REFERENCES transactions(transaction_id),
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
);

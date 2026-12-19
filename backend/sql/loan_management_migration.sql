-- Add fields used by manually reviewed, single-payoff loans.
SET @loan_interest_rate_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'loans'
      AND COLUMN_NAME = 'interest_rate'
);
SET @loan_interest_rate_sql = IF(
    @loan_interest_rate_exists = 0,
    'ALTER TABLE `loans` ADD COLUMN `interest_rate` DECIMAL(5, 2) NOT NULL DEFAULT 2.50',
    'SELECT 1'
);
PREPARE loan_interest_rate_stmt FROM @loan_interest_rate_sql;
EXECUTE loan_interest_rate_stmt;
DEALLOCATE PREPARE loan_interest_rate_stmt;

SET @loan_created_at_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'loans'
      AND COLUMN_NAME = 'created_at'
);
SET @loan_created_at_sql = IF(
    @loan_created_at_exists = 0,
    'ALTER TABLE `loans` ADD COLUMN `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',
    'SELECT 1'
);
PREPARE loan_created_at_stmt FROM @loan_created_at_sql;
EXECUTE loan_created_at_stmt;
DEALLOCATE PREPARE loan_created_at_stmt;

SET @loan_approved_at_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'loans'
      AND COLUMN_NAME = 'approved_at'
);
SET @loan_approved_at_sql = IF(
    @loan_approved_at_exists = 0,
    'ALTER TABLE `loans` ADD COLUMN `approved_at` DATETIME NULL',
    'SELECT 1'
);
PREPARE loan_approved_at_stmt FROM @loan_approved_at_sql;
EXECUTE loan_approved_at_stmt;
DEALLOCATE PREPARE loan_approved_at_stmt;

SET @loan_paid_at_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'loans'
      AND COLUMN_NAME = 'paid_at'
);
SET @loan_paid_at_sql = IF(
    @loan_paid_at_exists = 0,
    'ALTER TABLE `loans` ADD COLUMN `paid_at` DATETIME NULL',
    'SELECT 1'
);
PREPARE loan_paid_at_stmt FROM @loan_paid_at_sql;
EXECUTE loan_paid_at_stmt;
DEALLOCATE PREPARE loan_paid_at_stmt;

UPDATE loans
SET approved_at = COALESCE(approved_at, created_at)
WHERE UPPER(status) = 'APPROVED';

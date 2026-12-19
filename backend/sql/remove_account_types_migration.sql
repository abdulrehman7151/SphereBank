-- Remove the account-type lookup and its reference from existing databases.
SET @account_type_foreign_key = (
    SELECT CONCAT('ALTER TABLE `accounts` DROP FOREIGN KEY `', CONSTRAINT_NAME, '`')
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'accounts'
      AND COLUMN_NAME = 'account_type_id'
      AND REFERENCED_TABLE_NAME = 'account_types'
    LIMIT 1
);
SET @account_type_foreign_key = COALESCE(@account_type_foreign_key, 'SELECT 1');
PREPARE remove_account_type_foreign_key FROM @account_type_foreign_key;
EXECUTE remove_account_type_foreign_key;
DEALLOCATE PREPARE remove_account_type_foreign_key;

SET @account_type_column_exists = (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'accounts'
      AND COLUMN_NAME = 'account_type_id'
);
SET @remove_account_type_column = IF(
    @account_type_column_exists > 0,
    'ALTER TABLE `accounts` DROP COLUMN `account_type_id`',
    'SELECT 1'
);
PREPARE remove_account_type_column FROM @remove_account_type_column;
EXECUTE remove_account_type_column;
DEALLOCATE PREPARE remove_account_type_column;

DROP TABLE IF EXISTS account_types;

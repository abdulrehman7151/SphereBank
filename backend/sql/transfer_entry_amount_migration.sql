-- Run once on existing databases before deploying transfer ledger writes.
ALTER TABLE transaction_entries
    ADD COLUMN amount DECIMAL(18, 2) NULL;

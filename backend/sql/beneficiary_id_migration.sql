-- Repair existing beneficiary tables so new saved recipients get generated IDs.
ALTER TABLE beneficiaries
    MODIFY beneficiary_id BIGINT NOT NULL AUTO_INCREMENT;

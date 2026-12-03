ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoice_balance_valid;
ALTER TABLE invoices ADD CONSTRAINT invoice_balance_valid CHECK (paid_total <= total AND credit_total <= total);

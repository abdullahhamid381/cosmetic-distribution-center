ALTER TABLE invoices ADD COLUMN IF NOT EXISTS refunded_total NUMERIC(14,2) NOT NULL DEFAULT 0;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='invoices'::regclass AND conname='invoice_refund_valid') THEN
  ALTER TABLE invoices ADD CONSTRAINT invoice_refund_valid
   CHECK (refunded_total >= 0 AND refunded_total <= GREATEST(0,paid_total+credit_total-total));
 END IF;
END $$;

CREATE TABLE IF NOT EXISTS shop_refunds (
 id BIGSERIAL PRIMARY KEY,
 request_id UUID NOT NULL UNIQUE,
 invoice_id BIGINT NOT NULL REFERENCES invoices(id),
 amount NUMERIC(14,2) NOT NULL CHECK (amount>0),
 refund_date DATE NOT NULL,
 method TEXT NOT NULL CHECK (method IN ('CASH','BANK','EASYPAISA','JAZZCASH','OTHER')),
 reference TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 reversed_at TIMESTAMPTZ,
 reversed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
 reversal_reason TEXT
);
CREATE INDEX IF NOT EXISTS shop_refunds_invoice_idx ON shop_refunds(invoice_id,id);
CREATE INDEX IF NOT EXISTS shop_refunds_date_idx ON shop_refunds(refund_date,id);

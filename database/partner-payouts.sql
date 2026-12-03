CREATE TABLE IF NOT EXISTS partner_profit_payouts (
  id BIGSERIAL PRIMARY KEY,
  request_id UUID NOT NULL UNIQUE,
  partner SMALLINT NOT NULL CHECK (partner BETWEEN 1 AND 3),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('CASH','BANK','EASYPAISA','JAZZCASH','OTHER')),
  reference TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  earned_at_payout NUMERIC(14,2) NOT NULL CHECK (earned_at_payout >= amount),
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS partner_profit_payouts_partner_idx ON partner_profit_payouts(partner);

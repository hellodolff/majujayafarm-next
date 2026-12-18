-- Accounts receivable fields for harvests (piutang hasil panen)
ALTER TABLE harvests ADD COLUMN IF NOT EXISTS payment_term TEXT NOT NULL DEFAULT 'cash';
ALTER TABLE harvests ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE harvests ADD COLUMN IF NOT EXISTS paid_amount NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE harvests ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'paid';

UPDATE harvests
SET payment_term = COALESCE(payment_term, 'cash'),
    paid_amount = COALESCE(NULLIF(paid_amount, 0), COALESCE(net_amount,0)),
    payment_status = 'paid'
WHERE payment_status IS NULL OR (payment_status = 'paid' AND paid_amount = 0 AND COALESCE(net_amount,0) > 0);

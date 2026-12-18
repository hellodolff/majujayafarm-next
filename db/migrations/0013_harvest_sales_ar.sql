-- Accounts receivable fields for harvest sales (piutang hasil panen)
ALTER TABLE harvest_sales ADD COLUMN IF NOT EXISTS payment_term TEXT NOT NULL DEFAULT 'cash';
ALTER TABLE harvest_sales ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE harvest_sales ADD COLUMN IF NOT EXISTS paid_amount NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE harvest_sales ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'paid';

UPDATE harvest_sales
SET payment_term = COALESCE(payment_term, 'cash'),
    paid_amount = COALESCE(NULLIF(paid_amount, 0), COALESCE(quantity,0) * COALESCE(price_per_kg,0)),
    payment_status = 'paid'
WHERE payment_status IS NULL OR (payment_status = 'paid' AND paid_amount = 0 AND COALESCE(quantity,0) * COALESCE(price_per_kg,0) > 0);

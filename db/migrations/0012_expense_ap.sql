-- Accounts payable fields for general expenses (hutang ke pekerja/orang)
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS payment_term TEXT NOT NULL DEFAULT 'cash';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS paid_amount NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'paid';

UPDATE expenses
SET payment_term = COALESCE(payment_term, 'cash'),
    paid_amount = COALESCE(NULLIF(paid_amount, 0), COALESCE(amount, 0)),
    payment_status = 'paid'
WHERE payment_status IS NULL OR (payment_status = 'paid' AND paid_amount = 0 AND COALESCE(amount, 0) > 0);

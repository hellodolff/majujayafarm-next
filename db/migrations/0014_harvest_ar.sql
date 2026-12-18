-- Accounts receivable fields for harvests (piutang hasil panen)
ALTER TABLE harvests ADD COLUMN IF NOT EXISTS payment_term TEXT NOT NULL DEFAULT 'cash';
ALTER TABLE harvests ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE harvests ADD COLUMN IF NOT EXISTS paid_amount NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE harvests ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'paid';
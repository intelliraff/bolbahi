CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL, preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en','hi','te')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS customers (
 id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL, phone TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS customers_user_name_idx ON customers(user_id, lower(name));
CREATE TABLE IF NOT EXISTS transactions (
 id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL,
 transaction_type TEXT NOT NULL CHECK (transaction_type IN ('sale','repayment')),
 amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
 payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','upi','credit')),
 description TEXT NOT NULL DEFAULT '', idempotency_key TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS transactions_user_idempotency_idx ON transactions(user_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS transactions_user_created_idx ON transactions(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS transactions_customer_idx ON transactions(customer_id,created_at DESC);
CREATE TABLE IF NOT EXISTS expenses (
 id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 category TEXT NOT NULL, amount NUMERIC(12,2) NOT NULL CHECK (amount > 0), description TEXT NOT NULL DEFAULT '', idempotency_key TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS expenses_user_idempotency_idx ON expenses(user_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS expenses_user_created_idx ON expenses(user_id,created_at DESC);

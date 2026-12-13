-- Part 7, Milestone 1: Critical Database Integrity, Cascade Resolution & Optional Dining Plan Link

-- 1. Resolve cascade deadlock between payment_sessions -> payment_attempts (ON DELETE CASCADE)
--    and payment_refunds.payment_attempt_id (previously ON DELETE RESTRICT).
--    Normal refund history remains preserved because payment_attempts rows are append-only;
--    only full parent group/order/session cleanup cascades cleanly without orphan rows or 23503 errors.
ALTER TABLE payment_refunds
  DROP CONSTRAINT IF EXISTS payment_refunds_payment_attempt_id_fkey;

ALTER TABLE payment_refunds
  ADD CONSTRAINT payment_refunds_payment_attempt_id_fkey
  FOREIGN KEY (payment_attempt_id)
  REFERENCES payment_attempts(id)
  ON DELETE CASCADE;

-- 2. Support explicit PARTIALLY_REFUNDED and REFUNDED payment session lifecycle states
--    and allow a new active session when prior sessions are CANCELLED, EXPIRED, or REFUNDED.
ALTER TABLE payment_sessions
  DROP CONSTRAINT IF EXISTS payment_sessions_status_check;

ALTER TABLE payment_sessions
  ADD CONSTRAINT payment_sessions_status_check
  CHECK (
    status IN (
      'CREATED',
      'ALLOCATED',
      'AWAITING_PAYMENT',
      'PARTIALLY_PAID',
      'PAID',
      'PARTIALLY_REFUNDED',
      'REFUNDED',
      'CANCELLED',
      'EXPIRED',
      'FAILED'
    )
  );

DROP INDEX IF EXISTS idx_payment_sessions_active_order;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_sessions_active_order
  ON payment_sessions (order_id)
  WHERE status NOT IN ('CANCELLED', 'EXPIRED', 'REFUNDED');

-- 3. Add optional idempotency key tracking for payment refunds to prevent duplicate partial refunds.
ALTER TABLE payment_refunds
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_refunds_idempotency
  ON payment_refunds (payment_session_id, user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 4. Add optional SquadDine dining plan reference to group_orders while preserving existing orders
--    and keeping SquadDine and SquadOrder independently operable.
ALTER TABLE group_orders
  ADD COLUMN IF NOT EXISTS dining_plan_id UUID REFERENCES dining_plans(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_group_orders_dining_plan
  ON group_orders (dining_plan_id)
  WHERE dining_plan_id IS NOT NULL;

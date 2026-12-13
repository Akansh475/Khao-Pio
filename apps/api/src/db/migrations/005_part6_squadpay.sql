-- Part 6: SquadPay Payment Orchestration, Allocation Engine, Ledger & Simulated Checkout

CREATE TABLE IF NOT EXISTS payment_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  split_strategy TEXT NOT NULL
    CHECK (split_strategy IN ('HOST_PAYS', 'EQUAL_SPLIT', 'ITEM_WISE')),
  allocation_version INTEGER NOT NULL DEFAULT 1 CHECK (allocation_version >= 1),
  status TEXT NOT NULL DEFAULT 'CREATED'
    CHECK (
      status IN (
        'CREATED',
        'ALLOCATED',
        'AWAITING_PAYMENT',
        'PARTIALLY_PAID',
        'PAID',
        'CANCELLED',
        'EXPIRED',
        'FAILED'
      )
    ),
  is_demo_mode BOOLEAN NOT NULL DEFAULT true,
  provider_id TEXT NOT NULL DEFAULT 'demo-simulated-gateway',
  total_amount_cents BIGINT NOT NULL CHECK (total_amount_cents >= 0),
  order_snapshot_json JSONB NOT NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_sessions_group_created
  ON payment_sessions (group_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_sessions_active_order
  ON payment_sessions (order_id)
  WHERE status NOT IN ('CANCELLED', 'EXPIRED');

CREATE TABLE IF NOT EXISTS payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_session_id UUID NOT NULL REFERENCES payment_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  strategy TEXT NOT NULL
    CHECK (strategy IN ('HOST_PAYS', 'EQUAL_SPLIT', 'ITEM_WISE')),
  allocation_version INTEGER NOT NULL CHECK (allocation_version >= 1),
  item_subtotal_cents BIGINT NOT NULL DEFAULT 0 CHECK (item_subtotal_cents >= 0),
  tax_allocation_cents BIGINT NOT NULL DEFAULT 0 CHECK (tax_allocation_cents >= 0),
  delivery_allocation_cents BIGINT NOT NULL DEFAULT 0 CHECK (delivery_allocation_cents >= 0),
  packaging_allocation_cents BIGINT NOT NULL DEFAULT 0 CHECK (packaging_allocation_cents >= 0),
  discount_allocation_cents BIGINT NOT NULL DEFAULT 0 CHECK (discount_allocation_cents >= 0),
  amount_owed_cents BIGINT NOT NULL DEFAULT 0 CHECK (amount_owed_cents >= 0),
  amount_paid_cents BIGINT NOT NULL DEFAULT 0 CHECK (amount_paid_cents >= 0),
  amount_refunded_cents BIGINT NOT NULL DEFAULT 0 CHECK (amount_refunded_cents >= 0),
  payment_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (
      payment_status IN (
        'NOT_REQUIRED',
        'PENDING',
        'PROCESSING',
        'PAID',
        'FAILED',
        'REFUNDED',
        'PARTIALLY_REFUNDED',
        'CANCELLED'
      )
    ),
  line_items_json JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payment_allocations_unique_user UNIQUE (payment_session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_payment_allocations_session
  ON payment_allocations (payment_session_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_user
  ON payment_allocations (user_id);

CREATE TABLE IF NOT EXISTS payment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_session_id UUID NOT NULL REFERENCES payment_sessions(id) ON DELETE CASCADE,
  allocation_id UUID NOT NULL REFERENCES payment_allocations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  provider_id TEXT NOT NULL,
  payment_method_placeholder TEXT NOT NULL
    CHECK (
      payment_method_placeholder IN (
        'DEMO_INSTANT_PAY',
        'DEMO_UPI_SIMULATOR',
        'DEMO_CARD_SIMULATOR'
      )
    ),
  idempotency_key TEXT NOT NULL,
  transaction_reference TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('INITIATED', 'PROCESSING', 'SUCCEEDED', 'FAILED')),
  failure_reason TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT payment_attempts_idempotency_unique UNIQUE (payment_session_id, user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_session
  ON payment_attempts (payment_session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_session_id UUID NOT NULL REFERENCES payment_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payment_attempt_id UUID REFERENCES payment_attempts(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL
    CHECK (
      event_type IN (
        'OBLIGATION_CREATED',
        'PAYMENT_ATTEMPT_INITIATED',
        'PAYMENT_SIMULATION_SUCCEEDED',
        'PAYMENT_SIMULATION_FAILED',
        'PAYMENT_REFUNDED',
        'PAYMENT_CANCELLED',
        'PAYMENT_ADJUSTMENT'
      )
    ),
  amount_cents BIGINT NOT NULL CHECK (amount_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  transaction_reference TEXT NOT NULL,
  status TEXT NOT NULL,
  idempotency_key TEXT,
  notes TEXT NOT NULL DEFAULT '',
  is_simulated BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_ledger_session_created
  ON payment_ledger_entries (payment_session_id, created_at ASC);

CREATE TABLE IF NOT EXISTS payment_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_session_id UUID NOT NULL REFERENCES payment_sessions(id) ON DELETE CASCADE,
  allocation_id UUID NOT NULL REFERENCES payment_allocations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payment_attempt_id UUID NOT NULL REFERENCES payment_attempts(id) ON DELETE RESTRICT,
  initiated_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'FAILED')),
  transaction_reference TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_refunds_session
  ON payment_refunds (payment_session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_session_id UUID NOT NULL REFERENCES payment_sessions(id) ON DELETE CASCADE,
  target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sent_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  outstanding_cents BIGINT NOT NULL CHECK (outstanding_cents >= 0),
  message TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'IN_APP_ONLY' CHECK (channel = 'IN_APP_ONLY'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_reminders_session_target
  ON payment_reminders (payment_session_id, target_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_provider_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_session_id UUID NOT NULL REFERENCES payment_sessions(id) ON DELETE CASCADE,
  payment_attempt_id UUID REFERENCES payment_attempts(id) ON DELETE SET NULL,
  provider_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}',
  is_simulated BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_provider_events_session
  ON payment_provider_events (payment_session_id, created_at ASC);

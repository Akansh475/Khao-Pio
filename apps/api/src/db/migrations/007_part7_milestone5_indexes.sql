-- Part 7, Milestone 5: Production Query Indexes & Expiration Sweep Optimization

CREATE INDEX IF NOT EXISTS idx_group_invitations_created_by
  ON group_invitations (created_by_user_id);

CREATE INDEX IF NOT EXISTS idx_recommendation_sessions_created_by
  ON recommendation_sessions (created_by_user_id);

CREATE INDEX IF NOT EXISTS idx_voting_sessions_open_expiry
  ON voting_sessions (closes_at)
  WHERE status = 'OPEN' AND closes_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_voting_votes_user
  ON voting_votes (user_id);

CREATE INDEX IF NOT EXISTS idx_dining_plans_created_by
  ON dining_plans (created_by_user_id);

CREATE INDEX IF NOT EXISTS idx_group_orders_created_by
  ON group_orders (created_by_user_id);

CREATE INDEX IF NOT EXISTS idx_order_cart_items_user
  ON order_cart_items (user_id);

CREATE INDEX IF NOT EXISTS idx_payment_sessions_created_by
  ON payment_sessions (created_by_user_id);

CREATE INDEX IF NOT EXISTS idx_payment_sessions_open_expiry
  ON payment_sessions (expires_at)
  WHERE expires_at IS NOT NULL
    AND status IN ('CREATED', 'ALLOCATED', 'AWAITING_PAYMENT', 'PARTIALLY_PAID');

CREATE INDEX IF NOT EXISTS idx_payment_attempts_allocation
  ON payment_attempts (allocation_id);

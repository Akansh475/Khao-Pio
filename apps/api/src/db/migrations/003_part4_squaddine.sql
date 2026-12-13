-- Part 4: SquadDine Restaurant Discovery, Shortlists, Dining Plans & Reservation Handoff

CREATE TABLE IF NOT EXISTS restaurant_cache (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  external_id TEXT NOT NULL,
  is_demo_data BOOLEAN NOT NULL DEFAULT true,
  name TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  location_area TEXT NOT NULL,
  price_tier TEXT NOT NULL CHECK (price_tier IN ('$', '$$', '$$$', '$$$$')),
  estimated_price_per_person NUMERIC(10, 2) NOT NULL CHECK (estimated_price_per_person >= 0),
  rating NUMERIC(3, 2) CHECK (rating IS NULL OR (rating >= 0 AND rating <= 5)),
  payload_json JSONB NOT NULL,
  cached_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_cache_cuisine ON restaurant_cache (cuisine);
CREATE INDEX IF NOT EXISTS idx_restaurant_cache_area ON restaurant_cache (location_area);

CREATE TABLE IF NOT EXISTS dining_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  dining_date DATE NOT NULL,
  preferred_time TEXT NOT NULL,
  location_area TEXT NOT NULL,
  party_size INTEGER NOT NULL CHECK (party_size >= 1 AND party_size <= 100),
  max_budget_per_person NUMERIC(10, 2) NOT NULL CHECK (max_budget_per_person >= 0),
  effective_budget_cap NUMERIC(10, 2) NOT NULL CHECK (effective_budget_cap >= 0),
  max_distance_km NUMERIC(6, 2) NOT NULL CHECK (max_distance_km > 0),
  occasion TEXT NOT NULL DEFAULT '',
  additional_requirements TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'SHORTLISTED', 'VOTING', 'RESTAURANT_SELECTED', 'HANDOFF_INITIATED')),
  recommendation_session_id UUID REFERENCES recommendation_sessions(id) ON DELETE SET NULL,
  voting_session_id UUID REFERENCES voting_sessions(id) ON DELETE SET NULL,
  selected_shortlist_item_id UUID,
  handoff_status TEXT NOT NULL DEFAULT 'NOT_STARTED'
    CHECK (handoff_status IN ('NOT_STARTED', 'EXTERNAL_LINK_OPENED', 'CONTACT_COPIED')),
  handoff_external_url TEXT,
  handoff_opened_at TIMESTAMPTZ,
  handoff_notes TEXT NOT NULL DEFAULT '',
  ai_mode TEXT CHECK (ai_mode IS NULL OR ai_mode IN ('ai', 'deterministic-fallback')),
  ai_provider_label TEXT,
  ai_fallback_reason TEXT,
  provider_meta_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT dining_plans_title_not_blank CHECK (length(trim(title)) > 0),
  CONSTRAINT dining_plans_location_not_blank CHECK (length(trim(location_area)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_dining_plans_group_created
  ON dining_plans (group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dining_shortlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dining_plan_id UUID NOT NULL REFERENCES dining_plans(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL,
  voting_option_id UUID REFERENCES voting_options(id) ON DELETE SET NULL,
  rank INTEGER NOT NULL CHECK (rank >= 1),
  restaurant_snapshot JSONB NOT NULL,
  cost_estimate_json JSONB NOT NULL,
  overall_score NUMERIC(5, 2) NOT NULL CHECK (overall_score >= 0 AND overall_score <= 100),
  fairness_score NUMERIC(5, 2) NOT NULL CHECK (fairness_score >= 0 AND fairness_score <= 100),
  budget_score NUMERIC(5, 2) NOT NULL CHECK (budget_score >= 0 AND budget_score <= 100),
  dietary_score NUMERIC(5, 2) NOT NULL CHECK (dietary_score >= 0 AND dietary_score <= 100),
  preference_score NUMERIC(5, 2) NOT NULL CHECK (preference_score >= 0 AND preference_score <= 100),
  members_satisfied INTEGER NOT NULL CHECK (members_satisfied >= 0),
  total_members INTEGER NOT NULL CHECK (total_members >= 0),
  reasons TEXT[] NOT NULL DEFAULT '{}',
  compromises TEXT[] NOT NULL DEFAULT '{}',
  excluded_allergens TEXT[] NOT NULL DEFAULT '{}',
  hard_constraints_passed BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT dining_shortlist_unique_plan_restaurant UNIQUE (dining_plan_id, restaurant_id)
);

CREATE INDEX IF NOT EXISTS idx_dining_shortlist_plan_rank
  ON dining_shortlist_items (dining_plan_id, rank ASC);

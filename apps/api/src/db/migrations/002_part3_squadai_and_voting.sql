-- Part 3: SquadAI Decision Engine & Group Voting Infrastructure

CREATE TABLE IF NOT EXISTS group_member_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preferred_cuisines TEXT[] NOT NULL DEFAULT '{}',
  dietary_style TEXT NOT NULL DEFAULT 'omnivore'
    CHECK (dietary_style IN ('omnivore', 'vegetarian', 'vegan', 'pescatarian', 'eggetarian')),
  dietary_restrictions TEXT[] NOT NULL DEFAULT '{}',
  food_allergies TEXT[] NOT NULL DEFAULT '{}',
  max_individual_budget NUMERIC(10, 2)
    CHECK (max_individual_budget IS NULL OR max_individual_budget >= 0),
  preferred_food_categories TEXT[] NOT NULL DEFAULT '{}',
  disliked_ingredients TEXT[] NOT NULL DEFAULT '{}',
  ambience_preferences TEXT[] NOT NULL DEFAULT '{}',
  additional_notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT group_member_preferences_unique UNIQUE (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_gmp_group_id ON group_member_preferences (group_id);
CREATE INDEX IF NOT EXISTS idx_gmp_user_id ON group_member_preferences (user_id);

CREATE TABLE IF NOT EXISTS group_preference_summaries (
  group_id UUID PRIMARY KEY REFERENCES groups(id) ON DELETE CASCADE,
  summary_json JSONB NOT NULL,
  compatibility_index NUMERIC(5, 2) NOT NULL CHECK (compatibility_index >= 0 AND compatibility_index <= 100),
  member_count INTEGER NOT NULL CHECK (member_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS recommendation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ecosystem TEXT NOT NULL DEFAULT 'shared'
    CHECK (ecosystem IN ('shared', 'squad-dine', 'squad-order')),
  generation_mode TEXT NOT NULL
    CHECK (generation_mode IN ('ai', 'deterministic-fallback')),
  provider_label TEXT NOT NULL,
  fallback_reason TEXT,
  summary_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rec_sessions_group_created
  ON recommendation_sessions (group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS recommendation_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES recommendation_sessions(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL CHECK (rank >= 1),
  title TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  category TEXT NOT NULL,
  dietary_tags TEXT[] NOT NULL DEFAULT '{}',
  estimated_budget NUMERIC(10, 2) NOT NULL CHECK (estimated_budget >= 0),
  overall_score NUMERIC(5, 2) NOT NULL CHECK (overall_score >= 0 AND overall_score <= 100),
  members_satisfied INTEGER NOT NULL CHECK (members_satisfied >= 0),
  total_members INTEGER NOT NULL CHECK (total_members >= 0),
  budget_score NUMERIC(5, 2) NOT NULL CHECK (budget_score >= 0 AND budget_score <= 100),
  dietary_score NUMERIC(5, 2) NOT NULL CHECK (dietary_score >= 0 AND dietary_score <= 100),
  preference_score NUMERIC(5, 2) NOT NULL CHECK (preference_score >= 0 AND preference_score <= 100),
  fairness_score NUMERIC(5, 2) NOT NULL CHECK (fairness_score >= 0 AND fairness_score <= 100),
  reasons TEXT[] NOT NULL DEFAULT '{}',
  compromises TEXT[] NOT NULL DEFAULT '{}',
  excluded_allergens TEXT[] NOT NULL DEFAULT '{}',
  hard_constraints_passed BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT rec_results_unique_rank UNIQUE (session_id, rank)
);

CREATE INDEX IF NOT EXISTS idx_rec_results_session_id ON recommendation_results (session_id);

CREATE TABLE IF NOT EXISTS voting_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  ecosystem TEXT NOT NULL DEFAULT 'shared'
    CHECK (ecosystem IN ('shared', 'squad-dine', 'squad-order')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  closes_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT voting_sessions_title_not_blank CHECK (length(trim(title)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_voting_sessions_group_created
  ON voting_sessions (group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS voting_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voting_session_id UUID NOT NULL REFERENCES voting_sessions(id) ON DELETE CASCADE,
  recommendation_result_id UUID REFERENCES recommendation_results(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT voting_options_title_not_blank CHECK (length(trim(title)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_voting_options_session_id ON voting_options (voting_session_id);

CREATE TABLE IF NOT EXISTS voting_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voting_session_id UUID NOT NULL REFERENCES voting_sessions(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES voting_options(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT voting_votes_unique_user_per_session UNIQUE (voting_session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_voting_votes_session_id ON voting_votes (voting_session_id);
CREATE INDEX IF NOT EXISTS idx_voting_votes_option_id ON voting_votes (option_id);

-- Part 2: Authentication, User Profiles, Groups, Memberships & Invitations

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_email_not_blank CHECK (length(trim(email)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  food_budget NUMERIC(10, 2),
  dietary_preferences TEXT[] NOT NULL DEFAULT '{}',
  favourite_cuisines TEXT[] NOT NULL DEFAULT '{}',
  food_restrictions TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_name_not_blank CHECK (length(trim(full_name)) > 0),
  CONSTRAINT user_profiles_budget_non_negative CHECK (food_budget IS NULL OR food_budget >= 0)
);

CREATE TABLE IF NOT EXISTS groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  max_budget_per_person NUMERIC(10, 2) NOT NULL,
  host_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT groups_name_not_blank CHECK (length(trim(name)) > 0),
  CONSTRAINT groups_budget_non_negative CHECK (max_budget_per_person >= 0)
);

CREATE INDEX IF NOT EXISTS idx_groups_host_user_id ON groups (host_user_id);

CREATE TABLE IF NOT EXISTS group_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('HOST', 'MEMBER')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT group_memberships_unique_member UNIQUE (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_memberships_user_id ON group_memberships (user_id);
CREATE INDEX IF NOT EXISTS idx_group_memberships_group_id ON group_memberships (group_id);

CREATE TABLE IF NOT EXISTS group_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  max_uses INTEGER,
  uses_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT group_invitations_code_unique UNIQUE (code),
  CONSTRAINT group_invitations_code_not_blank CHECK (length(trim(code)) > 0),
  CONSTRAINT group_invitations_max_uses_positive CHECK (max_uses IS NULL OR max_uses > 0),
  CONSTRAINT group_invitations_uses_non_negative CHECK (uses_count >= 0)
);

CREATE INDEX IF NOT EXISTS idx_group_invitations_group_id ON group_invitations (group_id);
CREATE INDEX IF NOT EXISTS idx_group_invitations_active_code ON group_invitations (code) WHERE is_active = true;

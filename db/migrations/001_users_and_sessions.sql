-- Step 1 of moving off .data/*.json: customer & admin accounts, sign-in sessions, password resets.

-- Every account: customers and team members (admins) alike.
CREATE TABLE users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name           text NOT NULL DEFAULT '',
  last_name            text NOT NULL DEFAULT '',
  phone                text NOT NULL DEFAULT '',
  email                text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash        text NOT NULL,               -- scrypt "salt:key"; never the real password
  address              jsonb,                       -- { country, line1, city, state, postalCode }

  -- Customer Management: 'inactive' = blocked from signing in.
  customer_status      text CHECK (customer_status IN ('inactive')),

  -- Team Management (NULL for customers).
  role                 text CHECK (role IN ('admin')),
  team_role_id         text,                        -- 'super-admin', 'admin', 'no-role' or a custom role id
  team_status          text CHECK (team_status IN ('active', 'inactive')),
  permissions          text[],                      -- per-person override; NULL = use the role's permissions
  added_to_team_at     timestamptz,
  profile_completed_at timestamptz,
  avatar               jsonb,                       -- { ext, updatedAt } of the uploaded profile photo

  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz,
  last_login_at        timestamptz,
  password_changed_at  timestamptz
);

CREATE INDEX users_team_idx ON users (role) WHERE role IS NOT NULL;

-- One row per signed-in browser. The cookie holds a random token; only its SHA-256 hash is stored,
-- so a copy of this table can't be used to sign in. Deleting rows signs people out.
CREATE TABLE sessions (
  token_hash   text PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  remember     boolean NOT NULL DEFAULT false,      -- "Remember me" (30 days) vs. 1 day
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- "Forgot password" links. Single-use, expire after 30 minutes; only the hash is stored.
CREATE TABLE password_reset_tokens (
  token_hash   text PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);

CREATE INDEX password_reset_tokens_user_idx ON password_reset_tokens (user_id);

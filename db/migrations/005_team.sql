-- Step 5: Team Management (was .data/team.json). Team members themselves are rows in users
-- (role = 'admin', team_role_id, team_status); these tables hold custom roles and invitations.
-- The built-in roles (Super Admin, Admin, No role) live in the code, not here.

CREATE TABLE team_roles (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  description  text NOT NULL DEFAULT '',
  permissions  text[] NOT NULL DEFAULT '{}',   -- e.g. {products.create, orders.status, …}
  active       boolean NOT NULL DEFAULT true,  -- deactivated roles give no permissions
  created_by   uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz
);

CREATE UNIQUE INDEX team_roles_name_key ON team_roles (lower(name));

-- Pending invitations. Only the SHA-256 hash of the emailed token is stored.
CREATE TABLE team_invites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email       text NOT NULL UNIQUE,             -- a new invite for the same email replaces the old one
  first_name  text NOT NULL DEFAULT '',
  last_name   text NOT NULL DEFAULT '',
  role_id     text NOT NULL,                    -- a built-in role id ('admin', …) or a team_roles id
  invited_by  uuid REFERENCES users (id) ON DELETE SET NULL,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

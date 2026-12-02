// Give an existing account admin access (or take it away):
//   npm run make-admin -- you@example.com          -> make Super Admin
//   npm run make-admin -- you@example.com --remove -> remove admin access
// The account must already exist (sign up on the site first). Only that one account is changed.
import pg from "pg";

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error("Usage: npm run make-admin -- <email> [--remove]");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run this through npm (npm run make-admin -- …) so .env.local is loaded.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const sql =
    flag === "--remove"
      ? `UPDATE users SET role = NULL, team_role_id = NULL, team_status = NULL, added_to_team_at = NULL, permissions = NULL, updated_at = now()
         WHERE email = $1 RETURNING email`
      : // Full access (Super Admin). Other roles are given from Admin → Team Mgt.
        `UPDATE users SET role = 'admin', team_role_id = 'super-admin', team_status = 'active',
           added_to_team_at = COALESCE(added_to_team_at, now()), updated_at = now()
         WHERE email = $1 RETURNING email`;
  const { rows } = await client.query(sql, [email.trim().toLowerCase()]);
  if (!rows.length) {
    console.error(`No account uses ${email}. Sign up on the site first, then run this again.`);
    process.exitCode = 1;
  } else {
    console.log(`${rows[0].email} is ${flag === "--remove" ? "no longer an admin" : "now a Super Admin"}.`);
  }
} finally {
  await client.end();
}

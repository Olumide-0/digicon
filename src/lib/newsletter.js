// Newsletter subscribers (server only): table newsletter_subscribers (db/migrations/007_newsletter.sql).
// Unsubscribe links carry a signature of the email made with AUTH_SECRET, so nobody can unsubscribe
// someone else by guessing.
import { createHmac, timingSafeEqual } from "node:crypto";
import { query, queryOne } from "@/lib/db";
import { siteUrl } from "@/lib/email";

const normalize = (email) => String(email ?? "").trim().toLowerCase();

function signature(email) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set.");
  return createHmac("sha256", secret).update(`newsletter:${normalize(email)}`).digest("base64url");
}

export const unsubscribeUrl = (email) =>
  `${siteUrl()}/newsletter/unsubscribe?email=${encodeURIComponent(normalize(email))}&sig=${signature(email)}`;

export function validUnsubscribe(email, sig) {
  if (!email || !sig) return false;
  const a = Buffer.from(signature(email));
  const b = Buffer.from(String(sig));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Returns "new" (first time, or coming back after unsubscribing) or "already".
export async function subscribe(email) {
  // `before` sees the row as it was before this statement changed it.
  const row = await queryOne(
    `WITH before AS (SELECT unsubscribed_at FROM newsletter_subscribers WHERE email = $1),
     saved AS (
       INSERT INTO newsletter_subscribers (email) VALUES ($1)
       ON CONFLICT (email) DO UPDATE
         SET subscribed_at = CASE WHEN newsletter_subscribers.unsubscribed_at IS NOT NULL THEN now() ELSE newsletter_subscribers.subscribed_at END,
             unsubscribed_at = NULL
       RETURNING email
     )
     SELECT (SELECT count(*) FROM saved) AS saved, EXISTS (SELECT 1 FROM before WHERE unsubscribed_at IS NULL) AS was_subscribed`,
    [normalize(email)]
  );
  return row.was_subscribed ? "already" : "new";
}

// Returns true if they were subscribed.
export async function unsubscribe(email) {
  return (await query("UPDATE newsletter_subscribers SET unsubscribed_at = now() WHERE email = $1 AND unsubscribed_at IS NULL RETURNING email", [normalize(email)])).length > 0;
}

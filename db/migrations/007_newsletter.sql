-- Step 7: newsletter sign-ups from the footer ("Subscribe to get the latest on sales …").

CREATE TABLE newsletter_subscribers (
  email            text PRIMARY KEY CHECK (email = lower(email)),
  subscribed_at    timestamptz NOT NULL DEFAULT now(),
  unsubscribed_at  timestamptz                       -- set when they click "Unsubscribe"; NULL = subscribed
);

-- Step 6: messages from the "Contact us" form (was .data/messages.json).

CREATE TABLE contact_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  email       text NOT NULL,
  message     text NOT NULL,
  emailed     boolean NOT NULL DEFAULT false,   -- forwarded to the shop's inbox
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX contact_messages_created_idx ON contact_messages (created_at DESC);

-- Step 4: online payments (Paystack).

ALTER TABLE orders
  ADD COLUMN payment_reference text UNIQUE,              -- the latest Paystack transaction reference for this order
  ADD COLUMN payment_channel   text,                     -- card, bank, ussd, bank_transfer … (from Paystack)
  ADD COLUMN paid_at           timestamptz,
  ADD COLUMN stock_taken       boolean NOT NULL DEFAULT false;  -- units already taken out of stock for this order

-- Orders placed before online payments took their stock at checkout.
UPDATE orders SET stock_taken = true;

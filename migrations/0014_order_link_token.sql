-- Every order has a private, unguessable link token (orders.public_token, 128 random bits as 32 hex characters; added in 0008 with a unique index).
-- The customer page /o/<token> and the QR codes on the invoice and packing slip use it. This migration (1) gives a token to any order that has none
-- (for example one created by a path that did not set it) and (2) makes sure every future order gets one even if the code forgets to.
UPDATE orders SET public_token = lower(hex(randomblob(16))) WHERE public_token IS NULL OR public_token = '';
CREATE TRIGGER IF NOT EXISTS orders_token_default AFTER INSERT ON orders
WHEN NEW.public_token IS NULL OR NEW.public_token = ''
BEGIN
  UPDATE orders SET public_token = lower(hex(randomblob(16))) WHERE id = NEW.id;
END;

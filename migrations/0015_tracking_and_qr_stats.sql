-- Order tracking and QR statistics.
-- tracking_token: a SEPARATE private token (128 random bits, 32 hex characters) for the tracking page /t/<token>. It is independent of public_token (the QR code /o/<token>),
-- so either link can be regenerated without touching the other. Existing orders get one here; a trigger gives every new order one.
ALTER TABLE orders ADD COLUMN tracking_token TEXT;
UPDATE orders SET tracking_token = lower(hex(randomblob(16))) WHERE tracking_token IS NULL OR tracking_token = '';
CREATE UNIQUE INDEX orders_tracking_token ON orders(tracking_token);
CREATE TRIGGER orders_tracking_token_default AFTER INSERT ON orders
WHEN NEW.tracking_token IS NULL OR NEW.tracking_token = ''
BEGIN
  UPDATE orders SET tracking_token = lower(hex(randomblob(16))) WHERE id = NEW.id;
END;

-- QR page statistics: plain counters per order, no personal data (no IP, no device, no name).
ALTER TABLE orders ADD COLUMN qr_scan_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN qr_last_scanned_at TEXT;
ALTER TABLE orders ADD COLUMN reorder_clicks INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN reorder_last_at TEXT;

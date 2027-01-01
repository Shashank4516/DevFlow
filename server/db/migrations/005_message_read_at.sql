-- When a direct message was seen, for "Seen 2 min ago". Messages read before this column
-- existed keep it empty and just say "Seen".
ALTER TABLE messages ADD COLUMN read_at TIMESTAMPTZ;

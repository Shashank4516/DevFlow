-- Live presence (see src/lib/presence.js): when the server confirms that someone left
-- (their last tab closed and none of their tabs pinged since), it records the time here.
-- They count as offline until their next ping, instead of for the rest of the online window.
ALTER TABLE users ADD COLUMN last_offline_at TIMESTAMPTZ;

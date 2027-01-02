-- The message being answered, for the quote above a reply. Empty for ordinary messages, and
-- emptied when the original is deleted: the reply itself stays.
ALTER TABLE messages
  ADD COLUMN reply_to_id BIGINT REFERENCES messages(id) ON DELETE SET NULL;
CREATE INDEX messages_reply_to_idx ON messages (reply_to_id) WHERE reply_to_id IS NOT NULL;

ALTER TABLE chat_channel_messages
  ADD COLUMN reply_to_id BIGINT REFERENCES chat_channel_messages(id) ON DELETE SET NULL;
CREATE INDEX chat_channel_messages_reply_to_idx ON chat_channel_messages (reply_to_id) WHERE reply_to_id IS NOT NULL;

-- The Producer Agent: breaking news that waits for the owner's approval keeps what the desk wrote
-- (the lines, the picture or video, the channels) with its question, to go out on a yes.
ALTER TABLE agent_asks ADD COLUMN data TEXT NOT NULL DEFAULT '{}';

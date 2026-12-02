-- Build door: a screenshot link and a one-paragraph write-up per project, so the ship checklist
-- can say what is missing. Additive and defaulted; existing rows read as not yet filled in.
ALTER TABLE projects ADD COLUMN screenshot_url TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN writeup        TEXT NOT NULL DEFAULT '';

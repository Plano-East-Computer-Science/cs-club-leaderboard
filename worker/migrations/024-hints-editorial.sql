-- Launch D2: optional hints (newline-separated, up to three) and an official editorial on bank problems.
ALTER TABLE problems ADD COLUMN hints TEXT;
ALTER TABLE problems ADD COLUMN editorial TEXT;

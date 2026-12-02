-- Launch H2: link a graduate to their own club account so a mentor sees their mentees on /me. Additive, nullable.
ALTER TABLE alumni ADD COLUMN user_id INTEGER REFERENCES users(id);

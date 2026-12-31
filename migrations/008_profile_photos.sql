ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_image_id INT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_avatar_image_id_fkey'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT users_avatar_image_id_fkey
      FOREIGN KEY (avatar_image_id) REFERENCES images(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS users_avatar_image_idx ON users(avatar_image_id);

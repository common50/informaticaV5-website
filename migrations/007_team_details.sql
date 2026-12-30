-- teams krijgen een beschrijving en zichtbaarheid voor het aanmaakformulier
-- (3 velden uit het formulier -> 3 aparte kolommen in teams)
-- idempotent: deploy.sh draait dit bestand bij elke deploy opnieuw

DROP TABLE IF EXISTS suggestions;

ALTER TABLE teams ADD COLUMN IF NOT EXISTS description VARCHAR(280) NOT NULL DEFAULT '';
ALTER TABLE teams ADD COLUMN IF NOT EXISTS privacy VARCHAR(20) NOT NULL DEFAULT 'open';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teams_privacy_check') THEN
        ALTER TABLE teams ADD CONSTRAINT teams_privacy_check CHECK (privacy IN ('open', 'besloten'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS teams_name_lower_idx ON teams (LOWER(name));

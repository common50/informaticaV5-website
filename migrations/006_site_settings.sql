-- 006: site-brede instellingen, zoals de professionele modus
--
-- draai dit een keer tegen je bestaande database:
--   psql "$DATABASE_URL" -f migrations/006_site_settings.sql
--
-- alles hieronder is idempotent, dus tweemaal draaien mag

CREATE TABLE IF NOT EXISTS site_settings (
    key VARCHAR(50) PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW()
);

INSERT INTO site_settings (key, value) VALUES ('professional_mode', 'false')
ON CONFLICT (key) DO NOTHING;

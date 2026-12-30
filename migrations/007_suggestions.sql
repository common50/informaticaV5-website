-- 007: school-opdracht B3 – tabel voor het invoerformulier op /toevoegen
--
-- alles hieronder is idempotent, dus tweemaal draaien mag

CREATE TABLE IF NOT EXISTS suggestions (
    id SERIAL PRIMARY KEY,
    naam VARCHAR(50) NOT NULL,
    categorie VARCHAR(30) NOT NULL,
    titel VARCHAR(100) NOT NULL,
    bericht VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS suggestions_created_at_idx ON suggestions (created_at DESC);

-- Visitas ao link de indicação (/r/CODIGO): uma por visitante por dia. Guarda só um resumo embaralhado (hash) do
-- visitante, nunca o IP, para contar pessoas diferentes sem identificar ninguém.
CREATE TABLE referral_visit (
    id                BIGSERIAL PRIMARY KEY,
    representative_id BIGINT      NOT NULL REFERENCES representative (id) ON DELETE CASCADE,
    visited_on        DATE        NOT NULL,
    visitor_hash      VARCHAR(64) NOT NULL,
    CONSTRAINT ux_referral_visit UNIQUE (representative_id, visited_on, visitor_hash)
);
CREATE INDEX ix_referral_visit_rep_day ON referral_visit (representative_id, visited_on);

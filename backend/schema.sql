CREATE TABLE IF NOT EXISTS court_sessions (
    id text PRIMARY KEY,
    expires_at timestamptz NOT NULL,
    game text NOT NULL,
    snapshot jsonb NOT NULL,
    report text
);
CREATE INDEX IF NOT EXISTS court_expiry ON court_sessions (expires_at);

CREATE TABLE IF NOT EXISTS court_requests (
    minute timestamptz PRIMARY KEY,
    total integer NOT NULL
);

CREATE TABLE IF NOT EXISTS court_matchup_cache (
    cache_key text PRIMARY KEY,
    expires_at timestamptz NOT NULL,
    payload jsonb NOT NULL,
    cached_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS court_matchup_cache_expiry ON court_matchup_cache (expires_at);

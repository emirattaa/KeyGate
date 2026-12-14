CREATE TABLE IF NOT EXISTS tiers (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  duration_hours INTEGER NOT NULL,
  required_ads INTEGER NOT NULL,
  ad_wait_seconds INTEGER NOT NULL DEFAULT 10,
  ad_url TEXT NOT NULL DEFAULT 'https://example.com/ad'
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tier_id TEXT NOT NULL REFERENCES tiers(id) ON DELETE CASCADE,
  current_step INTEGER NOT NULL DEFAULT 0,
  required_steps INTEGER NOT NULL,
  step_started_at TIMESTAMPTZ,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  claimed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS keys (
  key_code TEXT PRIMARY KEY,
  tier_id TEXT NOT NULL,
  hwid TEXT,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO tiers (id, label, duration_hours, required_ads, ad_wait_seconds, ad_url)
VALUES
  ('1h', '1 Saatlik Erişim', 1, 1, 10, 'https://example.com/ad-1'),
  ('12h', '12 Saatlik Erişim', 12, 2, 10, 'https://example.com/ad-2'),
  ('24h', '24 Saatlik Erişim', 24, 3, 10, 'https://example.com/ad-3')
ON CONFLICT (id) DO NOTHING;

-- M27: daily platform stats history (legacy platformstats/statsGenerator).
CREATE TABLE IF NOT EXISTS platform_stats (
  day date PRIMARY KEY,
  stats jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

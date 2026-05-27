CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS hive_traces (
  id              BIGSERIAL PRIMARY KEY,
  tenant_id       TEXT NOT NULL DEFAULT 'experiment',
  namespace       TEXT NOT NULL DEFAULT 'global',
  domain          TEXT NOT NULL DEFAULT 'general',
  task_description TEXT NOT NULL,
  tool_sequence   TEXT[] NOT NULL,
  outcome         TEXT NOT NULL,
  total_tokens    INTEGER NOT NULL,
  latency_ms      INTEGER NOT NULL,
  embedding       vector(1536),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS hive_traces_embedding_idx
  ON hive_traces
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS hive_traces_domain_idx
  ON hive_traces (domain);

CREATE TABLE IF NOT EXISTS markov_v1_transitions (
  id              BIGSERIAL PRIMARY KEY,
  tenant_id       TEXT NOT NULL DEFAULT 'experiment',
  namespace       TEXT NOT NULL DEFAULT 'global',
  prev_tool       TEXT NOT NULL,
  next_tool       TEXT NOT NULL,
  count           INTEGER NOT NULL DEFAULT 1,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (tenant_id, namespace, prev_tool, next_tool)
);

CREATE INDEX IF NOT EXISTS markov_v1_lookup_idx
  ON markov_v1_transitions (tenant_id, namespace, prev_tool);

CREATE TABLE IF NOT EXISTS markov_v2_transitions (
  id              BIGSERIAL PRIMARY KEY,
  tenant_id       TEXT NOT NULL DEFAULT 'experiment',
  domain          TEXT NOT NULL,
  prev_tool       TEXT NOT NULL,
  next_tool       TEXT NOT NULL,
  count           INTEGER NOT NULL DEFAULT 1,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (tenant_id, domain, prev_tool, next_tool)
);

CREATE INDEX IF NOT EXISTS markov_v2_lookup_idx
  ON markov_v2_transitions (tenant_id, domain, prev_tool);

CREATE TABLE IF NOT EXISTS markov_v2_bigram (
  id              BIGSERIAL PRIMARY KEY,
  tenant_id       TEXT NOT NULL DEFAULT 'experiment',
  domain          TEXT NOT NULL,
  prev_tool_1     TEXT NOT NULL,
  prev_tool_2     TEXT NOT NULL,
  next_tool       TEXT NOT NULL,
  count           INTEGER NOT NULL DEFAULT 1,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (tenant_id, domain, prev_tool_1, prev_tool_2, next_tool)
);

CREATE INDEX IF NOT EXISTS markov_v2_bigram_lookup_idx
  ON markov_v2_bigram (tenant_id, domain, prev_tool_1, prev_tool_2);

CREATE TABLE IF NOT EXISTS first_tool_predictions (
  id              BIGSERIAL PRIMARY KEY,
  tenant_id       TEXT NOT NULL DEFAULT 'experiment',
  domain          TEXT NOT NULL,
  first_tool      TEXT NOT NULL,
  count           INTEGER NOT NULL DEFAULT 1,
  cluster_embedding vector(1536),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS first_tool_embedding_idx
  ON first_tool_predictions
  USING hnsw (cluster_embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE TABLE IF NOT EXISTS experiment_runs (
  id              BIGSERIAL PRIMARY KEY,
  run_id          TEXT NOT NULL,
  agent_type      TEXT NOT NULL,
  task_id         TEXT NOT NULL,
  task_domain     TEXT NOT NULL,
  task_description TEXT NOT NULL,
  task_complexity TEXT NOT NULL DEFAULT 'standard',
  tool_sequence   TEXT[] NOT NULL,
  expected_sequence TEXT[] NOT NULL,
  outcome         TEXT NOT NULL,
  total_tokens    INTEGER NOT NULL,
  llm_calls       INTEGER NOT NULL,
  latency_ms      INTEGER NOT NULL,
  knn_hit         BOOLEAN DEFAULT FALSE,
  markov_accuracy FLOAT DEFAULT 0.0,
  markov_hints_injected INTEGER DEFAULT 0,
  markov_hints_gated INTEGER DEFAULT 0,
  first_tool_correct BOOLEAN DEFAULT FALSE,
  distractor_tools_called INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

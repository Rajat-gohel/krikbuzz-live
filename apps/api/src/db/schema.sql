CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS matches (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'live',
  current_innings INT NOT NULL DEFAULT 1,
  current_over INT NOT NULL DEFAULT 0,
  last_seq INT NOT NULL DEFAULT 0,
  innings_summary JSONB DEFAULT NULL,
  simulation_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS balls (
  id SERIAL PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq INT NOT NULL,
  innings INT NOT NULL,
  over_num INT NOT NULL,
  ball_in_over INT NOT NULL,
  batter VARCHAR(100) NOT NULL,
  bowler VARCHAR(100) NOT NULL,
  runs INT NOT NULL DEFAULT 0,
  extras INT NOT NULL DEFAULT 0,
  is_legal BOOLEAN NOT NULL DEFAULT TRUE,
  is_wicket BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_type VARCHAR(60),
  commentary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(match_id, seq)
);

CREATE TABLE IF NOT EXISTS predictions (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  innings INT NOT NULL,
  over_num INT NOT NULL,
  bucket VARCHAR(10) NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  points_awarded INT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, match_id, innings, over_num)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name VARCHAR(100) NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls(match_id, seq);
CREATE INDEX IF NOT EXISTS idx_predictions_match_score ON predictions(match_id, user_id);
CREATE INDEX IF NOT EXISTS idx_chat_match_id ON chat_messages(match_id, id DESC);

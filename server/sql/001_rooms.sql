-- 房間功能的初版開發資料表。帳號、劇本與角色資料表完成後，再共同確認外鍵。
CREATE TABLE IF NOT EXISTS rooms (
  id uuid PRIMARY KEY,
  room_code varchar(6) NOT NULL UNIQUE CHECK (room_code ~ '^[A-Z0-9]{6}$'),
  gm_id text NOT NULL,
  script_id text NOT NULL,
  rule_system text NOT NULL,
  max_players integer NOT NULL CHECK (max_players BETWEEN 1 AND 8),
  scheduled_at timestamptz,
  is_public boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'playing', 'ended')),
  settings jsonb NOT NULL,
  announcement text CHECK (char_length(announcement) <= 1000),
  announcement_updated_at timestamptz,
  guide text,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS room_members (
  room_id uuid NOT NULL REFERENCES rooms(id),
  user_id text NOT NULL,
  character_id text,
  is_ready boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS rooms_public_waiting_idx ON rooms (scheduled_at) WHERE is_public AND status = 'waiting';

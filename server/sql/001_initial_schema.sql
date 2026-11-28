CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE segment AS ENUM ('treatment', 'control', 'outside');
CREATE TYPE media_type AS ENUM ('movie', 'tv');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text NOT NULL UNIQUE,
  name text NOT NULL,
  email text UNIQUE,
  country text NOT NULL,
  region char(2) NOT NULL,
  language text NOT NULL,
  device_type text NOT NULL CHECK (device_type IN ('mobile','tablet','desktop')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  is_active boolean NOT NULL DEFAULT false,
  segment segment NOT NULL DEFAULT 'outside',
  bucket numeric(6,3) NOT NULL CHECK (bucket >= 0 AND bucket < 100),
  segment_assigned_at timestamptz,
  genre_preference text[] NOT NULL DEFAULT '{}',
  is_admin boolean NOT NULL DEFAULT false
);
CREATE INDEX users_active_segment_idx ON users(is_active, segment);

CREATE TABLE catalogue_items (
  item_key text PRIMARY KEY,
  tmdb_id bigint NOT NULL,
  media_type media_type NOT NULL,
  title text NOT NULL,
  original_title text NOT NULL,
  overview text,
  release_date date,
  original_language text NOT NULL,
  genre_ids integer[] NOT NULL DEFAULT '{}',
  popularity double precision NOT NULL DEFAULT 0,
  vote_average double precision NOT NULL DEFAULT 0,
  vote_count integer NOT NULL DEFAULT 0,
  poster_url text,
  backdrop_url text,
  country text NOT NULL,
  region char(2) NOT NULL,
  is_upcoming boolean NOT NULL DEFAULT false
);
CREATE INDEX catalogue_media_region_idx ON catalogue_items(region, media_type);
CREATE INDEX catalogue_genres_idx ON catalogue_items USING gin(genre_ids);

CREATE TABLE rails_config (
  rail_id text PRIMARY KEY,
  title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('baseline','dynamic')),
  "order" integer NOT NULL,
  pinned boolean NOT NULL DEFAULT false,
  visible_segments segment[] NOT NULL,
  filter jsonb NOT NULL DEFAULT '{}',
  "limit" integer NOT NULL DEFAULT 20,
  enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE sessions (
  session_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  segment segment NOT NULL,
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  active_seconds integer NOT NULL DEFAULT 0,
  device_type text NOT NULL
);
CREATE TABLE events (
  event_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  session_id uuid NOT NULL,
  segment segment NOT NULL,
  event_type text NOT NULL,
  rail_id text,
  rail_position integer,
  tile_position integer,
  item_key text REFERENCES catalogue_items(item_key),
  media_type media_type,
  genre_ids integer[] NOT NULL DEFAULT '{}',
  country text NOT NULL,
  region char(2) NOT NULL,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX events_segment_time_idx ON events(segment, occurred_at);
CREATE INDEX events_user_time_idx ON events(user_id, occurred_at);
CREATE INDEX events_item_idx ON events(item_key);
CREATE INDEX events_rail_segment_idx ON events(rail_id, segment);
CREATE INDEX events_time_brin_idx ON events USING brin(occurred_at);
CREATE TABLE user_item_scores (user_id uuid NOT NULL REFERENCES users(id), item_key text NOT NULL REFERENCES catalogue_items(item_key), score double precision NOT NULL, PRIMARY KEY(user_id,item_key));
CREATE TABLE user_genre_affinity (user_id uuid NOT NULL REFERENCES users(id), genre_id integer NOT NULL, score double precision NOT NULL, PRIMARY KEY(user_id,genre_id));
CREATE TABLE user_country_affinity (user_id uuid NOT NULL REFERENCES users(id), region char(2) NOT NULL, score double precision NOT NULL, PRIMARY KEY(user_id,region));
CREATE TABLE user_rail_ranking (user_id uuid NOT NULL REFERENCES users(id), rail_id text NOT NULL REFERENCES rails_config(rail_id), score double precision NOT NULL, ranked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,rail_id));
CREATE TABLE experiment_config (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE experiment_config_audit (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor text NOT NULL, old_config jsonb NOT NULL, new_config jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task text NOT NULL, status text NOT NULL DEFAULT 'queued', result jsonb NOT NULL DEFAULT '{}', error text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE dirty_users (user_id uuid PRIMARY KEY REFERENCES users(id), marked_at timestamptz NOT NULL DEFAULT now());

CREATE MATERIALIZED VIEW analytics_daily_rail AS
SELECT date_trunc('day', occurred_at) AS day, segment, country, rail_id,
       count(*) FILTER (WHERE event_type='tile_impression') AS impressions,
       count(*) FILTER (WHERE event_type='tile_click') AS clicks,
       count(*) FILTER (WHERE event_type='detail_open') AS detail_opens
FROM events GROUP BY 1,2,3,4;
CREATE UNIQUE INDEX analytics_daily_rail_idx ON analytics_daily_rail(day, segment, country, rail_id);

INSERT INTO rails_config (rail_id, title, kind, "order", pinned, visible_segments, filter, "limit") VALUES
('popular-country-movies', 'Popular in {country}', 'baseline', 1, false, ARRAY['treatment','control','outside']::segment[], '{"mediaType":"movie","orderBy":"popularity","country":true}', 20),
('popular-country-tv', 'Popular in {country}', 'baseline', 2, false, ARRAY['treatment','control','outside']::segment[], '{"mediaType":"tv","orderBy":"popularity","country":true}', 20),
('trending', 'Trending Now', 'baseline', 3, true, ARRAY['treatment','control','outside']::segment[], '{"orderBy":"popularity"}', 20),
('top-movies', 'Top Rated Movies', 'baseline', 4, false, ARRAY['treatment','control','outside']::segment[], '{"mediaType":"movie","orderBy":"vote_average","minVoteCount":10}', 20),
('top-tv', 'Top Rated TV Shows', 'baseline', 5, false, ARRAY['treatment','control','outside']::segment[], '{"mediaType":"tv","orderBy":"vote_average","minVoteCount":10}', 20),
('made-for-you', 'Made for You', 'dynamic', 6, false, ARRAY['treatment']::segment[], '{"personalized":true}', 20),
('off-the-radar', 'Off the Radar', 'dynamic', 7, false, ARRAY['treatment']::segment[], '{"explore":true,"minVoteCount":10}', 20);

INSERT INTO experiment_config (key, value) VALUES
('remote', '{"activeWindowDays":15,"metricsEnabledSegments":["treatment","control"],"railTileLimit":20,"genrePopup":{"enabled":true,"showOncePerUser":true,"maxSelections":3}}'),
('personalization', '{"weights":{"tile_click":5,"detail_open":3,"tile_hover":1,"tile_impression":-0.2,"genre_selected":4,"search":2},"halfLifeDays":7,"minVoteCount":10,"minRating":7,"topK":10,"popularityWeight":0.2,"ratingWeight":0.3,"genreWeight":1,"countryWeight":0.5,"repeatClickPenalty":0.5,"exploreShare":0.25}');

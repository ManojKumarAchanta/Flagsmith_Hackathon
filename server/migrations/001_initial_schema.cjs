const fs = require('node:fs')
const path = require('node:path')

exports.up = (pgm) => {
  pgm.sql(fs.readFileSync(path.join(__dirname, '../sql/001_initial_schema.sql'), 'utf8'))
}

exports.down = (pgm) => {
  pgm.sql('DROP MATERIALIZED VIEW IF EXISTS analytics_daily_rail; DROP TABLE IF EXISTS dirty_users, jobs, experiment_config_audit, experiment_config, user_rail_ranking, user_country_affinity, user_genre_affinity, user_item_scores, events, sessions, rails_config, catalogue_items, users CASCADE; DROP TYPE IF EXISTS media_type; DROP TYPE IF EXISTS segment;')
}

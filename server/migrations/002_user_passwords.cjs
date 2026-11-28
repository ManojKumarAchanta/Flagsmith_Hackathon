const fs = require('node:fs')
const path = require('node:path')

exports.up = (pgm) => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', '002_user_passwords.sql'), 'utf8')
  pgm.sql(sql)
}

exports.down = (pgm) => {
  pgm.sql('ALTER TABLE users DROP COLUMN IF EXISTS password_hash;')
}

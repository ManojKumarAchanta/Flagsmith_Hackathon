import { sql } from 'kysely'
import { SCORING_BATCH_SIZE } from '../../constants/ops.constants.js'
import { db } from '../../db.js'
import { personalizationSettingsSchema } from '../../types/ops.types.js'

/** Recomputes personalized item, genre, country, and rail scores for treatment users in batches. */
export async function recomputeScores(): Promise<{ recomputed: boolean; usersProcessed: number }> {
  const configRow = await db
    .selectFrom('experiment_config')
    .select('value')
    .where('key', '=', 'personalization')
    .executeTakeFirst()

  const settings = personalizationSettingsSchema.parse(configRow?.value)
  const weights = JSON.stringify(settings.weights)

  const treatmentUsers = await db
    .selectFrom('users')
    .select('id')
    .where('segment', '=', 'treatment')
    .orderBy('id', 'asc')
    .execute()

  const treatmentUserIds = treatmentUsers.map((user) => user.id)

  for (let index = 0; index < treatmentUserIds.length; index += SCORING_BATCH_SIZE) {
    const batchIds = treatmentUserIds.slice(index, index + SCORING_BATCH_SIZE)
    const batchIdArray = sql<string[]>`ARRAY[${sql.join(batchIds)}]::uuid[]`

    await db.deleteFrom('user_item_scores').where('user_id', 'in', batchIds).execute()
    await db.deleteFrom('user_genre_affinity').where('user_id', 'in', batchIds).execute()
    await db.deleteFrom('user_country_affinity').where('user_id', 'in', batchIds).execute()
    await db.deleteFrom('user_rail_ranking').where('user_id', 'in', batchIds).execute()

    await sql`
      INSERT INTO user_genre_affinity(user_id,genre_id,score)
      SELECT e.user_id, genre_id,
        SUM(COALESCE((${weights}::jsonb ->> e.event_type)::float8,0)
          * exp(-ln(2) * greatest(0, extract(epoch from (now()-e.occurred_at))/86400) / ${settings.halfLifeDays})) AS score
      FROM events e
      CROSS JOIN LATERAL unnest(e.genre_ids) AS genre_id
      WHERE e.user_id = ANY(${batchIdArray})
      GROUP BY e.user_id,genre_id
      ON CONFLICT(user_id,genre_id) DO UPDATE SET score=EXCLUDED.score
    `.execute(db)

    await sql`
      INSERT INTO user_country_affinity(user_id,region,score)
      SELECT e.user_id, ci.region,
        SUM(COALESCE((${weights}::jsonb ->> e.event_type)::float8,0)
          * exp(-ln(2) * greatest(0, extract(epoch from (now()-e.occurred_at))/86400) / ${settings.halfLifeDays})) AS score
      FROM events e
      JOIN catalogue_items ci ON ci.item_key=e.item_key
      WHERE e.user_id = ANY(${batchIdArray})
      GROUP BY e.user_id,ci.region
      ON CONFLICT(user_id,region) DO UPDATE SET score=EXCLUDED.score
    `.execute(db)

    await sql`
      WITH signals AS (
        SELECT e.user_id,e.item_key,
          SUM(COALESCE((${weights}::jsonb ->> e.event_type)::float8,0)
            * exp(-ln(2) * greatest(0, extract(epoch from (now()-e.occurred_at))/86400) / ${settings.halfLifeDays})) AS signal_score,
          count(*) FILTER (WHERE e.event_type='tile_click') AS click_count
        FROM events e
        WHERE e.user_id = ANY(${batchIdArray}) AND e.item_key IS NOT NULL
        GROUP BY e.user_id,e.item_key
      )
      INSERT INTO user_item_scores(user_id,item_key,score)
      SELECT u.id,ci.item_key,
        (COALESCE(s.signal_score,0) / (1 + COALESCE(s.click_count,0) * ${settings.repeatClickPenalty}::float8))
        + COALESCE(ga.score,0) * ${settings.genreWeight}
        + COALESCE(ca.score,0) * ${settings.countryWeight}
        + ln(1 + greatest(ci.popularity,0)) * ${settings.popularityWeight}
        + CASE WHEN ci.vote_count >= ${settings.minVoteCount} THEN ci.vote_average * ${settings.ratingWeight} ELSE 0 END
      FROM users u CROSS JOIN catalogue_items ci
      LEFT JOIN signals s ON s.user_id=u.id AND s.item_key=ci.item_key
      LEFT JOIN LATERAL (
        SELECT AVG(score) AS score FROM user_genre_affinity
        WHERE user_id=u.id AND genre_id=ANY(ci.genre_ids)
      ) ga ON true
      LEFT JOIN user_country_affinity ca ON ca.user_id=u.id AND ca.region=ci.region
      WHERE u.id = ANY(${batchIdArray})
      ON CONFLICT(user_id,item_key) DO UPDATE SET score=EXCLUDED.score
    `.execute(db)

    await sql`
      INSERT INTO user_rail_ranking(user_id,rail_id,score)
      SELECT u.id,r.rail_id,
        CASE WHEN r.filter->>'explore'='true'
          THEN COALESCE(AVG(1/(1+uis.score)),0)
          ELSE COALESCE(AVG(uis.score),0) END
      FROM users u CROSS JOIN rails_config r
      LEFT JOIN user_item_scores uis ON uis.user_id=u.id
      WHERE u.id = ANY(${batchIdArray}) AND r.kind='dynamic' AND r.enabled
      GROUP BY u.id,r.rail_id,r.filter
      ON CONFLICT(user_id,rail_id) DO UPDATE SET score=EXCLUDED.score,ranked_at=now()
    `.execute(db)
  }

  await db.deleteFrom('dirty_users').execute()
  return { recomputed: true, usersProcessed: treatmentUserIds.length }
}

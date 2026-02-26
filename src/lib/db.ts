import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL!);

export default sql;

// ───────── SCHEMA INITIALIZATION ─────────
export async function initializeDatabase() {
    await sql`
    CREATE TABLE IF NOT EXISTS districts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      team TEXT NOT NULL,
      target INTEGER NOT NULL DEFAULT 0,
      target2 INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

    await sql`
    CREATE TABLE IF NOT EXISTS daily_entries (
      id SERIAL PRIMARY KEY,
      district_id TEXT NOT NULL REFERENCES districts(id) ON DELETE CASCADE,
      entry_date DATE NOT NULL,
      today_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(district_id, entry_date)
    )
  `;

    await sql`
    CREATE INDEX IF NOT EXISTS idx_daily_entries_date ON daily_entries(entry_date)
  `;

    await sql`
    CREATE INDEX IF NOT EXISTS idx_daily_entries_district ON daily_entries(district_id)
  `;
}

// ───────── QUERIES ─────────

// Upsert a district (create or update)
export async function upsertDistrict(
    id: string, name: string, team: string, target: number, target2: number
) {
    await sql`
    INSERT INTO districts (id, name, team, target, target2, updated_at)
    VALUES (${id}, ${name}, ${team}, ${target}, ${target2}, NOW())
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      team = EXCLUDED.team,
      target = EXCLUDED.target,
      target2 = EXCLUDED.target2,
      updated_at = NOW()
  `;
}

// Log a day's work for a district
export async function logDailyEntry(districtId: string, date: string, todayCount: number) {
    await sql`
    INSERT INTO daily_entries (district_id, entry_date, today_count)
    VALUES (${districtId}, ${date}, ${todayCount})
    ON CONFLICT (district_id, entry_date) DO UPDATE SET
      today_count = EXCLUDED.today_count
  `;
}

// Get all districts with computed weekly & monthly totals
export async function getDistrictsWithTotals(referenceDate?: string) {
    const refDate = referenceDate || new Date().toISOString().split('T')[0];

    const rows = await sql`
    SELECT 
      d.id,
      d.name,
      d.team,
      d.target,
      d.target2,
      COALESCE(today_entry.today_count, 0) AS today,
      COALESCE(weekly.total, 0) AS weekly,
      COALESCE(monthly.total, 0) AS monthly
    FROM districts d
    LEFT JOIN daily_entries today_entry 
      ON today_entry.district_id = d.id 
      AND today_entry.entry_date = ${refDate}::date
    LEFT JOIN LATERAL (
      SELECT SUM(de.today_count) AS total
      FROM daily_entries de
      WHERE de.district_id = d.id
        AND de.entry_date >= date_trunc('week', ${refDate}::date)
        AND de.entry_date <= ${refDate}::date
    ) weekly ON true
    LEFT JOIN LATERAL (
      SELECT SUM(de.today_count) AS total
      FROM daily_entries de
      WHERE de.district_id = d.id
        AND de.entry_date >= date_trunc('month', ${refDate}::date)
        AND de.entry_date <= ${refDate}::date
    ) monthly ON true
    ORDER BY d.team, d.name
  `;

    return rows;
}

// Get the daily log (all entries grouped by date)
export async function getDailyLog(month?: string) {
    const monthStart = month ? `${month}-01` : new Date().toISOString().slice(0, 8) + '01';

    const rows = await sql`
    SELECT 
      de.entry_date,
      d.id AS district_id,
      d.name AS district_name,
      d.team,
      de.today_count
    FROM daily_entries de
    JOIN districts d ON d.id = de.district_id
    WHERE de.entry_date >= ${monthStart}::date
      AND de.entry_date < (${monthStart}::date + INTERVAL '1 month')
    ORDER BY de.entry_date DESC, d.team, d.name
  `;

    return rows;
}

// Get daily totals for the chart (total across all districts per day)
export async function getDailyTotals(month?: string) {
    const monthStart = month ? `${month}-01` : new Date().toISOString().slice(0, 8) + '01';

    const rows = await sql`
    SELECT 
      de.entry_date,
      SUM(de.today_count) AS total,
      COUNT(DISTINCT de.district_id) AS district_count
    FROM daily_entries de
    WHERE de.entry_date >= ${monthStart}::date
      AND de.entry_date < (${monthStart}::date + INTERVAL '1 month')
    GROUP BY de.entry_date
    ORDER BY de.entry_date
  `;

    return rows;
}

// Get list of unique upload dates
export async function getUploadDates() {
    const rows = await sql`
    SELECT DISTINCT entry_date, COUNT(*) AS district_count, SUM(today_count) AS total
    FROM daily_entries
    GROUP BY entry_date
    ORDER BY entry_date DESC
  `;
    return rows;
}

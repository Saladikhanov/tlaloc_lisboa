// Read-only check of the legacy reservation copy (feature 008). Prints counts only, never
// connection details or guest data. Usage:
//   DATABASE_URL=... node scripts/verify-reservation-copy.mjs
// Exits non-zero if a legacy booking is missing from the single table or a reward-code
// reservation reference that resolved before no longer resolves.
import pg from "pg";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL (or DIRECT_URL).");
  process.exit(2);
}

const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const client = new pg.Client({
  connectionString: url,
  ssl: local ? false : { rejectUnauthorized: false },
});

const one = async (sql) => (await client.query(sql)).rows[0];

try {
  await client.connect();
  const legacy = await one(`select count(*)::int n from "Reservation"`);
  const single = await one(`select count(*)::int n from "ReservationV2"`);
  const missing = await one(
    `select count(*)::int n from "Reservation" r where not exists (select 1 from "ReservationV2" v where v.id = r.id)`,
  );
  const refs = await one(`
    with refs as (
      select "originReservationId" as rid from "RewardCode" where "originReservationId" is not null
      union all
      select "usedByReservationId" from "RewardCode" where "usedByReservationId" is not null
    )
    select
      count(*)::int total,
      count(*) filter (where exists (select 1 from "Reservation" r where r.id = rid)
                          or exists (select 1 from "ReservationV2" v where v.id = rid))::int resolved_before,
      count(*) filter (where exists (select 1 from "ReservationV2" v where v.id = rid))::int resolved_after
    from refs`);
  const totals = (await client.query(
    `select status::text, count(*)::int n from "RewardCode" group by 1 order by 1`,
  )).rows;

  console.log(`legacy table rows:            ${legacy.n}`);
  console.log(`single table rows:            ${single.n}`);
  console.log(`legacy ids missing in single: ${missing.n}`);
  console.log(`reward references total:      ${refs.total}`);
  console.log(`  resolved before (any table): ${refs.resolved_before}`);
  console.log(`  resolved after (single):     ${refs.resolved_after}`);
  console.log(`reward codes by status: ${totals.map((r) => `${r.status}=${r.n}`).join(", ") || "none"}`);

  const lost = refs.resolved_before - refs.resolved_after;
  if (missing.n > 0 || lost > 0) {
    console.error(`FAIL: ${missing.n} legacy id(s) missing, ${lost} reward reference(s) no longer resolve.`);
    process.exitCode = 1;
  } else {
    console.log("OK");
  }
} catch (error) {
  console.error("ERROR", error instanceof Error ? error.message.slice(0, 120) : "unknown");
  process.exitCode = 2;
} finally {
  await client.end().catch(() => {});
}

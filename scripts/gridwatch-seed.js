const GRIDWATCH_SEED_GUIDES = Object.freeze([
  Object.freeze({
    title: 'Switch Off Appliances Before an Outage',
    content: 'When power becomes unstable, switch off sensitive appliances and unplug non-essential devices. Wait for a steady supply before reconnecting them.',
    category: 'SAFETY',
  }),
  Object.freeze({
    title: 'Use Surge Protection for Sensitive Devices',
    content: 'Use a quality surge protector for computers, televisions, routers, and chargers. Replace damaged protectors and do not overload sockets.',
    category: 'SAFETY',
  }),
  Object.freeze({
    title: 'Reduce Unnecessary Electricity Use',
    content: 'Turn off lights, fans, and appliances that are not in use. Use daylight where practical and choose efficient bulbs when replacing them.',
    category: 'ENERGY_SAVING',
  }),
  Object.freeze({
    title: 'Keep a Simple Energy-Saving Routine',
    content: 'Group charging and appliance use when convenient, avoid leaving devices on standby, and check that refrigerators and freezers close properly.',
    category: 'ENERGY_SAVING',
  }),
  Object.freeze({
    title: 'Operate Backup Power in a Safe Location',
    content: 'Keep fuel-burning generators outdoors, away from doors and windows, and follow the manufacturer instructions. Never use them inside a room or enclosed space.',
    category: 'BACKUP_POWER',
  }),
  Object.freeze({
    title: 'Plan Backup Power Runtime',
    content: 'List essential devices first, estimate how long they are needed, and switch off non-essential loads to make stored or generator power last longer.',
    category: 'BACKUP_POWER',
  }),
  Object.freeze({
    title: 'Store Rechargeable Batteries Carefully',
    content: 'Keep batteries in a cool, dry place away from direct sunlight, water, and metal objects. Stop using any battery that is swollen, cracked, or leaking.',
    category: 'BATTERY_CARE',
  }),
  Object.freeze({
    title: 'Charge Batteries with the Correct Equipment',
    content: 'Use the charger supplied or recommended for the device, place it on a clear surface, and disconnect it if the battery or charger becomes unusually hot.',
    category: 'BATTERY_CARE',
  }),
  Object.freeze({
    title: 'Plan Study and Work Around Outages',
    content: 'Charge essential devices when power is available, keep offline copies of notes, and use official utility updates to plan important study or work sessions.',
    category: 'OUTAGE_PLANNING',
  }),
]);

const SEED_LOCK_KEY = 'gridwatchgh-safety-tip-seed';

const SEED_GUIDE_QUERY = `
  INSERT INTO safety_tips (
    title,
    content,
    category,
    is_official,
    is_published,
    published_at
  )
  SELECT $1, $2, $3, $4, $5, $6
  WHERE NOT EXISTS (
    SELECT 1
    FROM safety_tips
    WHERE title = $1 AND category = $3
  )
`;

async function seedGridwatchTips({
  pool,
  guides = GRIDWATCH_SEED_GUIDES,
  logger = console,
  now = new Date(),
} = {}) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('A PostgreSQL pool with connect() is required.');
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1))',
      [SEED_LOCK_KEY],
    );

    let inserted = 0;
    let skipped = 0;

    for (const guide of guides) {
      const result = await client.query(SEED_GUIDE_QUERY, [
        guide.title,
        guide.content,
        guide.category,
        false,
        true,
        now,
      ]);

      if (result.rowCount === 1) {
        inserted += 1;
      } else {
        skipped += 1;
      }
    }

    await client.query('COMMIT');

    if (logger && typeof logger.log === 'function') {
      logger.log(`Safety tip seed complete: ${inserted} inserted, ${skipped} already present.`);
    }

    return { inserted, skipped };
  } catch (error) {
    if (transactionStarted) {
      await client.query('ROLLBACK').catch(() => {});
    }

    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  // Loading the existing environment module loads .env and validates
  // DATABASE_URL without exposing its value.
  require('../src/config/gridwatch-env');
  const { gridwatchPool, closeGridwatchDatabase } = require('../src/config/gridwatch-db');

  try {
    await seedGridwatchTips({ pool: gridwatchPool });
  } catch {
    console.error('Safety tip seed failed. The transaction was rolled back.');
    process.exitCode = 1;
  } finally {
    await closeGridwatchDatabase();
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  GRIDWATCH_SEED_GUIDES,
  SEED_LOCK_KEY,
  SEED_GUIDE_QUERY,
  seedGridwatchTips,
};

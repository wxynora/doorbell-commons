// Dedicated seasonal tables on the existing Farm connection.
export function installChristmas(db) {
  const owner = 'farm TEXT NOT NULL REFERENCES farm_states(farm_id) ON DELETE CASCADE';
  db.exec(`
    CREATE TABLE IF NOT EXISTS christmas_moment(
      event INTEGER PRIMARY KEY, started INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS christmas_coins(
      ${owner}, amount INTEGER NOT NULL CHECK(amount>=0), PRIMARY KEY(farm));
    CREATE TABLE IF NOT EXISTS christmas_stall(
      ${owner}, day INTEGER NOT NULL, position INTEGER NOT NULL, guest TEXT NOT NULL,price INTEGER NOT NULL,
      base TEXT NOT NULL,trim TEXT NOT NULL,wrap TEXT NOT NULL,l TEXT,r TEXT,PRIMARY KEY(farm,day,position));
    CREATE TABLE IF NOT EXISTS christmas_wallet(
      ${owner}, material TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>=0), PRIMARY KEY(farm,material));
    CREATE TABLE IF NOT EXISTS christmas_progress(
      project TEXT NOT NULL, material TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>=0), PRIMARY KEY(project,material));
    CREATE TABLE IF NOT EXISTS christmas_receipts(
      ${owner}, side TEXT NOT NULL, id TEXT NOT NULL, op TEXT NOT NULL, args TEXT NOT NULL,
      result TEXT NOT NULL, PRIMARY KEY(farm,side,id));
    CREATE TABLE IF NOT EXISTS christmas_nights(
      ${owner}, night INTEGER NOT NULL, run TEXT NOT NULL, deadline INTEGER NOT NULL,
      coins INTEGER NOT NULL, tips INTEGER, PRIMARY KEY(farm,night), UNIQUE(farm,run));
    CREATE TABLE IF NOT EXISTS christmas_sales(
      ${owner}, run TEXT NOT NULL, position INTEGER NOT NULL, guest TEXT NOT NULL,
      card TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL, note TEXT NOT NULL,
      parcel TEXT, base TEXT NOT NULL, trim TEXT NOT NULL, wrap TEXT NOT NULL, l TEXT, r TEXT,
      PRIMARY KEY(farm,run,position), UNIQUE(farm,parcel),
      FOREIGN KEY(farm,run) REFERENCES christmas_nights(farm,run) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS christmas_visit_nights(night INTEGER PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS christmas_gifts(
      id TEXT PRIMARY KEY, sender TEXT REFERENCES farm_states(farm_id) ON DELETE SET NULL, sender_name TEXT NOT NULL,
      ${owner}, item TEXT NOT NULL, wrapping TEXT NOT NULL, card TEXT NOT NULL, opened INTEGER);
    CREATE INDEX IF NOT EXISTS christmas_pending_items ON christmas_gifts(farm,item) WHERE opened IS NULL;
    CREATE INDEX IF NOT EXISTS christmas_pending_gifts ON christmas_gifts(farm) WHERE opened IS NULL;
  `);
}

export const days = [
    [
        "wreath",
        "bell_tomato"
    ],
    [
        "stocking",
        "snowball_vegetable"
    ],
    [
        "lamp",
        "star_berry"
    ],
    [
        "cookie",
        "winter_wheat"
    ],
    [
        "friends",
        "bell_tomato",
        "star_berry"
    ]
];
export const finishes = [
    "bench",
    "mail",
    "sleigh",
    "arch",
    "tree"
];
export const shopOnly = [
    "clock",
    "hearth",
    "house",
    "swing",
    "train"
];
const localDay = (time)=>Math.floor((time + 8 * 3600000) / 86400000);
export const eventDay = (opensAt, now) => localDay(now) - localDay(opensAt);
const christmasClose = Date.parse("2026-12-26T00:00:00+08:00");
export const eventEnd = opensAt => Math.min(christmasClose,
    (localDay(opensAt) + days.length) * 86400000 - 8 * 3600000);
export function diaryStore(db, opensAt) {
    const closesAt = eventEnd(opensAt);
    const openDays = eventDay(opensAt, closesAt);
    db.exec(`
    CREATE TABLE IF NOT EXISTS christmas_stamps(
      farm TEXT NOT NULL REFERENCES farm_states(farm_id) ON DELETE CASCADE, day INTEGER NOT NULL, task TEXT NOT NULL, earned_at INTEGER NOT NULL, PRIMARY KEY(farm,day));
    CREATE TABLE IF NOT EXISTS christmas_awards(
      farm TEXT NOT NULL REFERENCES farm_states(farm_id) ON DELETE CASCADE, source TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY(farm,source,item));
  `);
    db.exec("CREATE INDEX IF NOT EXISTS christmas_owned_items ON christmas_awards(farm,item)");
    const earned = db.prepare("INSERT OR IGNORE INTO christmas_awards VALUES(?,?,?)");
    const stamp = db.prepare("INSERT OR IGNORE INTO christmas_stamps VALUES(?,?,?,?)");
    const stamps = db.prepare("SELECT day,task FROM christmas_stamps WHERE farm=? ORDER BY day");
    const awards = db.prepare("SELECT item FROM christmas_awards WHERE farm=? ORDER BY rowid");
    function finish(farm, item, grants) {
        if (earned.run(farm, "finish", item).changes) grants.push(item);
    }
    function record(farm, task, now, grants) {
        const day = localDay(now) - localDay(opensAt);
        const rewards = days[day];
        if (!rewards || now < opensAt || now >= closesAt || !stamp.run(farm, day, task, now).changes) return;
        for (const item of rewards.slice(1)) if (earned.run(farm, "day" + day, item).changes) grants.push(item);
        if (stamps.all(farm).length === openDays) finish(farm, "tree", grants);
    }
    function read(farm, now) {
        return {
            day: localDay(now) - localDay(opensAt),
            stamps: stamps.all(farm),
            awards: awards.all(farm).map((r)=>String(r.item))
        };
    }
    return {
        record,
        read,
        finish
    };
}

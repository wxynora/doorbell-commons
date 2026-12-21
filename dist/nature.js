// 铃野权威自然时间线：14 日生态季、稳定每日天气、三日预报与公共灾害事实。
// 本模块只持有世界事实。作物、牧场、钓鱼、病例与职业的真实结算由各自权威入口接线。
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { eventEnd } from "./christmas/calendar.js";
import { seasons } from "./content.js";
import { normalizeForecastPolicy, selectForecastCondition } from "./domain/nature/forecast-policy.js";

export const NATURE_WORLD_VERSION = 1;
const LEGACY_WEATHER_CONDITIONS = [
    "sunny", "cloudy", "light_rain", "heavy_rain", "thunderstorm",
    "fog", "hot", "dry_wind", "light_snow", "blizzard",
];
export const WEATHER_CONDITIONS = [...LEGACY_WEATHER_CONDITIONS, "cold_snap", "freezing_rain"];
export const DISASTER_TYPES = ["flood", "drought", "pest"];
export const DISASTER_PHASES = ["forecast", "active", "recovery"];
export const ECO_SEASON_DAYS = 14;
export const ECO_CYCLE_DAYS = ECO_SEASON_DAYS * 4;
export const FORECAST_FUTURE_DAYS = 3;

const DAY_MS = 86_400_000;
const BEIJING_OFFSET_MS = 8 * 3_600_000;
const WEATHER_WEIGHT_ROWS = {
    "春": [25, 20, 30, 10, 5, 10, 0, 0, 0, 0],
    "夏": [20, 10, 15, 10, 15, 5, 20, 5, 0, 0],
    "秋": [30, 25, 20, 5, 5, 10, 0, 5, 0, 0],
    "冬": [25, 20, 0, 0, 0, 5, 0, 10, 30, 10],
};
const DISASTER_PRIORITY = { flood: 0, drought: 1, pest: 2 };
const FLOOD_WEATHER = new Set(["heavy_rain", "thunderstorm"]);
const DROUGHT_WEATHER = new Set(["sunny", "hot", "dry_wind"]);
const PEST_WARM_WEATHER = new Set([
    "sunny", "cloudy", "light_rain", "heavy_rain", "thunderstorm", "fog", "hot",
]);
const PEST_MOIST_WEATHER = new Set(["light_rain", "cloudy", "fog"]);
const DROUGHT_RECOVERY_WEATHER = new Set(["light_rain", "heavy_rain", "thunderstorm"]);
const IMPACT_KINDS = new Set([
    "plot_pest", "plot_flooded", "plot_drought", "flood_fish", "animal_wet_cold", "animal_indigestion", "animal_dehydration", "animal_minor_injury",
    "plot_snow", "ranch_trough_frozen", "ranch_ground_ice", "ranch_bedding_wet",
]);
const IMPACT_KINDS_BY_DISASTER = {
    flood: new Set(["plot_flooded", "plot_pest", "flood_fish", "animal_wet_cold", "animal_indigestion"]),
    drought: new Set(["plot_drought", "animal_dehydration"]),
    pest: new Set(["plot_pest"]),
    winter: new Set(["animal_wet_cold", "animal_dehydration", "animal_minor_injury",
        "plot_snow", "ranch_trough_frozen", "ranch_ground_ice", "ranch_bedding_wet"]),
};
const IMPACT_RESOLUTION_KINDS = new Set(["owner", "visitor", "career", "natural", "transferred"]);

export class NatureContractError extends Error {
    constructor(code, message) {
        super(message);
        this.name = "NatureContractError";
        this.code = code;
    }
}

export function beijingDayIndex(now) {
    return Math.floor((Number(now) + BEIJING_OFFSET_MS) / DAY_MS);
}

export function beijingDayStart(dayIndex) {
    return dayIndex * DAY_MS - BEIJING_OFFSET_MS;
}

function assertDay(value, field) {
    if (!Number.isSafeInteger(value))
        throw new NatureContractError("invalid_nature_state", `${field} must be an integer Beijing day index`);
    return value;
}

function cleanSeed(value) {
    const seed = String(value ?? "").trim();
    if (!seed || seed.length > 128)
        throw new NatureContractError("invalid_nature_seed", "nature seed must contain 1 to 128 characters");
    return seed;
}

function clone(value) {
    return structuredClone(value);
}

function inactiveNatureWorld() {
    return {
        version: NATURE_WORLD_VERSION,
        status: "inactive",
        activationDay: null,
        lastAdvancedDay: null,
        seed: null,
        weatherPlan: [],
        currentEvent: null,
        settledEvents: [],
        cooldownUntilDay: null,
    };
}

function seasonIndexForDay(activationDay, dayIndex) {
    const elapsed = dayIndex - activationDay;
    if (elapsed < 0)
        return null;
    return Math.floor(elapsed / ECO_SEASON_DAYS) % seasons.length;
}

function christmasWindow(world, opensAt) {
    if (!Number.isSafeInteger(opensAt) || eventEnd(opensAt) <= opensAt)
        throw new NatureContractError("invalid_nature_state", "invalid Christmas window");
    return { opensAt, start: Math.max(world.activationDay, beijingDayIndex(opensAt)), end: beijingDayIndex(eventEnd(opensAt)) };
}

// Bind once to the authority. Rebuild only the affected tail of already published forecasts.
export function beginChristmasWeather(world, opensAt, now) {
    if (opensAt == null || now < opensAt || world.christmas || eventEnd(opensAt) <= opensAt) return;
    const window = christmasWindow(world, opensAt);
    if (window.start >= window.end || world.lastAdvancedDay >= window.end) return;
    world.christmas = window;
    const plan = world.weatherPlan;
    for (let i = 0; i < plan.length; i++) {
        if (plan[i].dayIndex >= window.start)
            plan[i] = plannedWeatherForDay(world, plan[i].dayIndex);
    }
}

function ordinaryDay(world, dayIndex) {
    const pause = world.christmas;
    return pause && dayIndex >= pause.end ? dayIndex - (pause.end - pause.start) : dayIndex;
}

export function ecologicalSeasonForDay(world, dayIndex) {
    if (world?.status !== "active")
        return null;
    const pause = world.christmas;
    if (pause && dayIndex >= pause.start && dayIndex < pause.end) {
        const day = dayIndex - pause.start + 1;
        return { id: "winter", name: seasons[3].name, index: 3, day, cycleDay: 3 * ECO_SEASON_DAYS + day,
            startsOnDay: pause.start, endsOnDay: pause.end - 1, definition: seasons[3] };
    }
    const calendarDay = ordinaryDay(world, dayIndex);
    const index = seasonIndexForDay(world.activationDay, calendarDay);
    if (index === null)
        return null;
    const season = seasons[index];
    const elapsed = calendarDay - world.activationDay;
    return {
        id: ["spring", "summer", "autumn", "winter"][index] ?? `season_${index}`,
        name: season.name,
        index,
        day: (elapsed % ECO_SEASON_DAYS) + 1,
        cycleDay: (elapsed % ECO_CYCLE_DAYS) + 1,
        startsOnDay: dayIndex - (elapsed % ECO_SEASON_DAYS),
        endsOnDay: dayIndex - (elapsed % ECO_SEASON_DAYS) + ECO_SEASON_DAYS - 1,
        definition: season,
    };
}

export function ecologicalSeasonAt(world, now) {
    return ecologicalSeasonForDay(world, beijingDayIndex(now));
}

function deterministicUnit(seed, scope) {
    const digest = createHash("sha256").update(`${seed}\u0000${scope}`, "utf8").digest();
    return digest.readUInt32BE(0) / 0x1_0000_0000;
}

function weightedWeather(seed, dayIndex, seasonName) {
    const weights = WEATHER_WEIGHT_ROWS[seasonName];
    if (!weights)
        throw new NatureContractError("invalid_nature_state", `missing weather weights for season ${seasonName}`);
    let needle = deterministicUnit(seed, `weather:${dayIndex}`) * 100;
    for (let i = 0; i < weights.length; i++) {
        needle -= weights[i];
        if (needle < 0)
            return LEGACY_WEATHER_CONDITIONS[i];
    }
    return LEGACY_WEATHER_CONDITIONS[LEGACY_WEATHER_CONDITIONS.length - 1];
}

export function plannedWeatherForDay(world, dayIndex) {
    if (world?.status !== "active")
        return null;
    const season = ecologicalSeasonForDay(world, dayIndex);
    if (!season)
        return null;
    const calendarDay = ordinaryDay(world, dayIndex);
    const revision = world.weatherRevisions?.find((entry) => entry.dayIndex === dayIndex);
    const pause = world.christmas;
    let condition = pause && dayIndex >= pause.start && dayIndex < pause.end ? "light_snow" : revision?.condition;
    if (!condition && world.weatherGeneration && calendarDay >= world.weatherGeneration.startDay &&
        world.weatherGeneration.policy.seasonWeights[season.id]) {
        const needsPrevious = world.weatherGeneration.policy.transitions.some(rule => rule.seasons.includes(season.id));
        const previousDay = dayIndex === pause?.end ? pause.start - 1 : dayIndex - 1;
        const previous = needsPrevious
            ? world.weatherPlan?.find(entry => entry.dayIndex === previousDay) ?? plannedWeatherForDay(world, previousDay)
            : null;
        condition = selectForecastCondition(world.weatherGeneration.policy, WEATHER_CONDITIONS,
            world.seed, calendarDay, season.id, previous?.condition ?? null);
    }
    condition ??= weightedWeather(world.seed, calendarDay, season.name);
    return {
        dayIndex,
        season: season.name,
        seasonDay: season.day,
        condition,
    };
}

function normalizeWeatherEntry(entry, world) {
    if (!entry || typeof entry !== "object")
        throw new NatureContractError("invalid_nature_state", "weather plan entry must be an object");
    const dayIndex = assertDay(entry.dayIndex, "weatherPlan.dayIndex");
    const planned = plannedWeatherForDay(world, dayIndex);
    if (!planned || entry.season !== planned.season || entry.seasonDay !== planned.seasonDay || entry.condition !== planned.condition)
        throw new NatureContractError("invalid_nature_state", `weather plan entry for day ${dayIndex} does not match the authority seed`);
    return planned;
}

function normalizeImpact(entry) {
    if (!entry || typeof entry !== "object")
        throw new NatureContractError("invalid_nature_state", "disaster impact must be an object");
    const impactId = String(entry.impactId ?? "").trim();
    const farmId = String(entry.farmId ?? "").trim();
    const objectId = String(entry.objectId ?? "").trim();
    const kind = String(entry.kind ?? "").trim();
    if (!impactId || !farmId || !objectId || !IMPACT_KINDS.has(kind))
        throw new NatureContractError("invalid_nature_state", "disaster impact identity is invalid");
    const resolvedAtDay = entry.resolvedAtDay == null ? null : assertDay(entry.resolvedAtDay, "impact.resolvedAtDay");
    const resolutionKind = entry.resolutionKind == null ? null : String(entry.resolutionKind).trim();
    const resolutionRef = entry.resolutionRef == null ? null : String(entry.resolutionRef).trim();
    if (resolvedAtDay == null && (resolutionKind != null || resolutionRef != null))
        throw new NatureContractError("invalid_nature_state", "unresolved disaster impact cannot contain resolution facts");
    if (resolvedAtDay != null && (!IMPACT_RESOLUTION_KINDS.has(resolutionKind) || !resolutionRef))
        throw new NatureContractError("invalid_nature_state", "resolved disaster impact must retain its authority resolution fact");
    return {
        impactId,
        farmId,
        objectId,
        kind,
        createdAtDay: assertDay(entry.createdAtDay, "impact.createdAtDay"),
        resolvedAtDay,
        resolutionKind,
        resolutionRef,
    };
}

function normalizeEvent(event) {
    if (!event || typeof event !== "object")
        throw new NatureContractError("invalid_nature_state", "current disaster event must be an object");
    const eventId = String(event.eventId ?? "").trim();
    const type = String(event.type ?? "").trim();
    const phase = String(event.phase ?? "").trim();
    if (!eventId || !(DISASTER_TYPES.includes(type) || type === "winter") || !DISASTER_PHASES.includes(phase))
        throw new NatureContractError("invalid_nature_state", "current disaster identity or phase is invalid");
    const triggerDays = Array.isArray(event.triggerDays)
        ? event.triggerDays.map((day) => assertDay(day, "event.triggerDays"))
        : [];
    const storyId = event.storyId;
    if (storyId !== undefined && (storyId !== "rain_not_yet" || type !== "flood"))
        throw new NatureContractError("invalid_nature_state", "unsupported story disaster");
    if (triggerDays.length < (storyId === "rain_not_yet" || type === "winter" ? 1 : 2))
        throw new NatureContractError("invalid_nature_state", "current disaster must retain its trigger days");
    const impacts = Array.isArray(event.impacts) ? event.impacts.map(normalizeImpact) : [];
    if (impacts.some((impact) => !IMPACT_KINDS_BY_DISASTER[type].has(impact.kind)))
        throw new NatureContractError("invalid_nature_state", `${type} disaster contains an impact from another disaster contract`);
    const normalized = {
        eventId,
        type,
        ...(storyId ? { storyId } : {}),
        region: "public_farm",
        phase,
        triggerDays,
        forecastedAtDay: assertDay(event.forecastedAtDay, "event.forecastedAtDay"),
        activeFromDay: assertDay(event.activeFromDay, "event.activeFromDay"),
        activatedAtDay: event.activatedAtDay == null ? null : assertDay(event.activatedAtDay, "event.activatedAtDay"),
        recoveryAtDay: event.recoveryAtDay == null ? null : assertDay(event.recoveryAtDay, "event.recoveryAtDay"),
        readyForSettlementAtDay: event.readyForSettlementAtDay == null
            ? null
            : assertDay(event.readyForSettlementAtDay, "event.readyForSettlementAtDay"),
        impacts,
    };
    if (event.floodWaterline !== undefined) {
        if (type !== "flood" || !Number.isSafeInteger(event.floodWaterline?.day) ||
            !Number.isFinite(event.floodWaterline?.height))
            throw new NatureContractError("invalid_nature_state", "invalid flood waterline");
        normalized.floodWaterline = { day: event.floodWaterline.day, height: event.floodWaterline.height };
    }
    if (event.impactTrackingComplete !== undefined) {
        if (type !== "winter" || event.impactTrackingComplete !== true)
            throw new NatureContractError("invalid_nature_state", "invalid winter impact tracking marker");
        normalized.impactTrackingComplete = true;
    }
    return normalized;
}

function normalizeSettledEvent(event) {
    const normalized = normalizeEvent({ ...event, phase: "recovery" });
    return {
        ...normalized,
        phase: "settled",
        settledAtDay: assertDay(event.settledAtDay, "event.settledAtDay"),
    };
}

export function normalizeNatureWorld(raw) {
    if (raw == null)
        return inactiveNatureWorld();
    if (!raw || typeof raw !== "object" || raw.version !== NATURE_WORLD_VERSION)
        throw new NatureContractError("invalid_nature_state", "unsupported nature world format");
    if (raw.status === "inactive")
        return inactiveNatureWorld();
    if (raw.status !== "active")
        throw new NatureContractError("invalid_nature_state", "nature world status is invalid");
    const world = {
        version: NATURE_WORLD_VERSION,
        status: "active",
        activationDay: assertDay(raw.activationDay, "activationDay"),
        lastAdvancedDay: null,
        seed: cleanSeed(raw.seed),
        weatherPlan: [],
        currentEvent: null,
        settledEvents: [],
        cooldownUntilDay: raw.cooldownUntilDay == null ? null : assertDay(raw.cooldownUntilDay, "cooldownUntilDay"),
    };
    world.lastAdvancedDay = raw.lastAdvancedDay == null
        ? world.activationDay - 1
        : assertDay(raw.lastAdvancedDay, "lastAdvancedDay");
    if (world.lastAdvancedDay < world.activationDay - 1)
        throw new NatureContractError("invalid_nature_state", "lastAdvancedDay cannot precede nature activation");
    if (raw.christmas !== undefined) {
        world.christmas = christmasWindow(world, raw.christmas?.opensAt);
        if (!isDeepStrictEqual(world.christmas, raw.christmas) || world.christmas.start >= world.christmas.end)
            throw new NatureContractError("invalid_nature_state", "inconsistent Christmas window");
    }
    if (raw.weatherRevisions !== undefined) {
        if (!Array.isArray(raw.weatherRevisions))
            throw new NatureContractError("invalid_nature_state", "weather revisions must be an array");
        const revisedDays = new Set();
        world.weatherRevisions = raw.weatherRevisions.map((entry) => {
            const dayIndex = assertDay(entry?.dayIndex, "weatherRevision.dayIndex");
            if (dayIndex < world.activationDay || revisedDays.has(dayIndex) ||
                !WEATHER_CONDITIONS.includes(entry.condition) ||
                !Number.isSafeInteger(entry.recordedAt) || entry.recordedAt < 0 ||
                entry.recordedAt >= beijingDayStart(dayIndex))
                throw new NatureContractError("invalid_nature_state", "invalid weather revision");
            revisedDays.add(dayIndex);
            return { dayIndex, condition: entry.condition, recordedAt: entry.recordedAt };
        }).sort((a, b) => a.dayIndex - b.dayIndex);
    }
    if (raw.weatherGeneration !== undefined) {
        const startDay = assertDay(raw.weatherGeneration?.startDay, "weatherGeneration.startDay");
        if (startDay <= world.activationDay)
            throw new NatureContractError("invalid_nature_state", "weather generation must start after activation");
        world.weatherGeneration = { startDay,
            policy: normalizeForecastPolicy(raw.weatherGeneration?.policy, WEATHER_CONDITIONS) };
    }
    const seenDays = new Set();
    const rawPlan = [...(Array.isArray(raw.weatherPlan) ? raw.weatherPlan : [])]
        .sort((a, b) => (a?.dayIndex ?? Infinity) - (b?.dayIndex ?? Infinity));
    world.weatherPlan = [];
    for (const entry of rawPlan) {
        const normalized = normalizeWeatherEntry(entry, world);
        if (seenDays.has(normalized.dayIndex))
            throw new NatureContractError("invalid_nature_state", `duplicate weather day ${normalized.dayIndex}`);
        seenDays.add(normalized.dayIndex);
        world.weatherPlan.push(normalized);
    }
    world.currentEvent = raw.currentEvent == null ? null : normalizeEvent(raw.currentEvent);
    if (world.currentEvent?.type === "winter")
        throw new NatureContractError("invalid_nature_state", "winter event requires its own source slot");
    world.settledEvents = (Array.isArray(raw.settledEvents) ? raw.settledEvents : []).map(normalizeSettledEvent);
    if (raw.storyEvent !== undefined) {
        world.storyEvent = raw.storyEvent == null ? null : normalizeEvent(raw.storyEvent);
        if (world.storyEvent && (world.storyEvent.storyId !== "rain_not_yet" ||
            world.storyEvent.eventId === world.currentEvent?.eventId ||
            world.settledEvents.some(event => event.eventId === world.storyEvent.eventId)))
            throw new NatureContractError("invalid_nature_state", "invalid story disaster binding");
    }
    if (raw.winterEvent !== undefined) {
        world.winterEvent = raw.winterEvent == null ? null : normalizeEvent(raw.winterEvent);
        if (world.winterEvent && (world.winterEvent.type !== "winter" ||
            world.winterEvent.eventId === world.currentEvent?.eventId ||
            world.winterEvent.eventId === world.storyEvent?.eventId ||
            world.settledEvents.some(event => event.eventId === world.winterEvent.eventId)))
            throw new NatureContractError("invalid_nature_state", "invalid winter disaster binding");
    }
    return world;
}

export function ongoingNatureEvents(world) {
    return [world?.currentEvent, world?.storyEvent, world?.winterEvent].filter(Boolean);
}

export function findNatureEvent(world, eventId) {
    return ongoingNatureEvents(world).find(event => event.eventId === eventId) ??
        world?.settledEvents?.find(event => event.eventId === eventId) ?? null;
}

/** Explicit episode launch only; ordinary disasters retain their original triggers. */
export function registerTogetherFlood(raw, now) {
    const world = normalizeNatureWorld(raw);
    if (world.status !== "active") return world;
    if (world.storyEvent || world.settledEvents.some(event => event.storyId === "rain_not_yet") ||
        world.currentEvent?.type === "flood") return world;
    const today = beijingDayIndex(now);
    // Only use the already published forecast, never invent/reseed a weather day.
    const storm = world.weatherPlan.find(entry => entry.dayIndex >= today &&
        entry.dayIndex <= today + FORECAST_FUTURE_DAYS && FLOOD_WEATHER.has(entry.condition));
    if (!storm) return world;
    world.storyEvent = {
        eventId: eventIdFor(world, "flood", storm.dayIndex), storyId: "rain_not_yet",
        type: "flood", region: "public_farm", phase: "forecast",
        triggerDays: [storm.dayIndex], forecastedAtDay: today, activeFromDay: storm.dayIndex,
        activatedAtDay: null, recoveryAtDay: null, readyForSettlementAtDay: null, impacts: [],
    };
    return normalizeNatureWorld(world);
}

export function createNatureSeed() {
    return randomBytes(16).toString("hex");
}

/** Bind reviewed rules only after the last already published weather day. */
export function enableWeatherGeneration(raw, { startDay, policy, now }) {
    const world = normalizeNatureWorld(raw);
    assertDay(startDay, "weatherGeneration.startDay");
    if (world.status !== "active" || !Number.isSafeInteger(now) || now < 0)
        throw new NatureContractError("invalid_weather_generation", "weather generation requires an active authority and time");
    const normalized = { startDay, policy: normalizeForecastPolicy(policy, WEATHER_CONDITIONS) };
    if (world.weatherGeneration) {
        if (!isDeepStrictEqual(world.weatherGeneration, normalized))
            throw new NatureContractError("weather_generation_conflict", "weather generation is already bound to another policy");
        return world;
    }
    const lastPublishedDay = world.weatherPlan.at(-1)?.dayIndex ?? world.activationDay - 1;
    if (startDay <= lastPublishedDay || startDay <= beijingDayIndex(now))
        throw new NatureContractError("weather_generation_published", "weather generation cannot change an already published day");
    world.weatherGeneration = normalized;
    return normalizeNatureWorld(world);
}

/** Trusted future-day adjustment; the seed, calendar and disaster history stay intact. */
export function reviseNatureWeather(raw, { dayIndex, condition, now }) {
    const world = normalizeNatureWorld(raw);
    assertDay(dayIndex, "weatherRevision.dayIndex");
    if (world.status !== "active" || !WEATHER_CONDITIONS.includes(condition) ||
        !Number.isSafeInteger(now) || now < 0)
        throw new NatureContractError("invalid_weather_revision", "weather revision is invalid");
    const existing = world.weatherRevisions?.find((entry) => entry.dayIndex === dayIndex);
    if (existing) {
        if (existing.condition !== condition)
            throw new NatureContractError("weather_revision_conflict", "weather revision already exists");
        return { changed: false, world };
    }
    if (dayIndex <= beijingDayIndex(now) || dayIndex <= world.lastAdvancedDay)
        throw new NatureContractError("weather_revision_not_future", "only future weather may be revised");
    if (world.weatherGeneration && dayIndex >= world.weatherGeneration.startDay - 1 &&
        world.weatherPlan.some(entry => entry.dayIndex >= world.weatherGeneration.startDay))
        throw new NatureContractError("weather_generation_published", "an already published generated forecast cannot be revised");
    world.weatherRevisions = [...(world.weatherRevisions ?? []), { dayIndex, condition, recordedAt: now }]
        .sort((a, b) => a.dayIndex - b.dayIndex);
    world.weatherPlan = world.weatherPlan.map((entry) => entry.dayIndex === dayIndex
        ? plannedWeatherForDay(world, dayIndex) : entry);
    return { changed: true, world: normalizeNatureWorld(world) };
}

export function activateNatureWorld(raw, { now, seed }) {
    const world = normalizeNatureWorld(raw);
    const activationDay = beijingDayIndex(now);
    const normalizedSeed = cleanSeed(seed);
    if (world.status === "active") {
        if (world.seed !== normalizedSeed)
            throw new NatureContractError("nature_already_activated", "nature world is already bound to another authority seed");
        return world;
    }
    return {
        ...inactiveNatureWorld(),
        status: "active",
        activationDay,
        lastAdvancedDay: activationDay - 1,
        seed: normalizedSeed,
    };
}

function weatherMap(world) {
    return new Map(world.weatherPlan.map((entry) => [entry.dayIndex, entry]));
}

export function ensureWeatherPlan(raw, now, futureDays = FORECAST_FUTURE_DAYS) {
    const world = normalizeNatureWorld(raw);
    if (world.status !== "active")
        return world;
    const today = beijingDayIndex(now);
    if (today < world.activationDay)
        return world;
    const byDay = weatherMap(world);
    const lastStored = world.weatherPlan.at(-1)?.dayIndex ?? (world.activationDay - 1);
    const start = Math.max(world.activationDay, lastStored + 1);
    const end = today + futureDays;
    for (let day = start; day <= end; day++) {
        const entry = plannedWeatherForDay(world, day);
        byDay.set(day, entry);
        world.weatherPlan.push(entry);
    }
    world.weatherPlan = [...byDay.values()].sort((a, b) => a.dayIndex - b.dayIndex);
    return world;
}

function eventIdFor(world, type, activeFromDay) {
    return createHash("sha256")
        .update(`${world.seed}\u0000disaster:${type}:${activeFromDay}`, "utf8")
        .digest("hex")
        .slice(0, 24);
}

function candidateAt(world, endDay, type) {
    const entries = weatherMap(world);
    const days = type === "drought"
        ? [endDay - 3, endDay - 2, endDay - 1, endDay]
        : [endDay - 2, endDay - 1, endDay];
    const actualDays = type === "flood" ? days.slice(-2) : days;
    const facts = actualDays.map((day) => entries.get(day) ?? plannedWeatherForDay(world, day));
    if (facts.some((fact) => !fact))
        return null;
    if (type === "flood" && !facts.every((fact) => FLOOD_WEATHER.has(fact.condition)))
        return null;
    if (type === "drought" && !facts.every((fact) => ["春", "夏", "秋"].includes(fact.season) && DROUGHT_WEATHER.has(fact.condition)))
        return null;
    if (type === "pest") {
        if (!facts.every((fact) => ["春", "夏"].includes(fact.season) && PEST_WARM_WEATHER.has(fact.condition)))
            return null;
        if (facts.filter((fact) => PEST_MOIST_WEATHER.has(fact.condition)).length < 2)
            return null;
    }
    return { type, triggerDays: facts.map((fact) => fact.dayIndex), activeFromDay: endDay };
}

function findForecastCandidate(world, today) {
    const candidates = [];
    for (let activeDay = today + 1; activeDay <= today + FORECAST_FUTURE_DAYS; activeDay++) {
        for (const type of DISASTER_TYPES) {
            const candidate = candidateAt(world, activeDay, type);
            if (candidate)
                candidates.push(candidate);
        }
    }
    return candidates.sort((a, b) => a.activeFromDay - b.activeFromDay
        || DISASTER_PRIORITY[a.type] - DISASTER_PRIORITY[b.type])[0] ?? null;
}

function recoveryStartsOnDay(world, event, day) {
    const byDay = weatherMap(world);
    const condition = (targetDay) => (byDay.get(targetDay) ?? plannedWeatherForDay(world, targetDay))?.condition;
    if (event.type === "flood")
        return day > event.activeFromDay && !FLOOD_WEATHER.has(condition(day));
    if (event.type === "drought")
        return day >= event.activeFromDay && DROUGHT_RECOVERY_WEATHER.has(condition(day));
    if (event.type === "pest")
        return day > event.activeFromDay
            && !PEST_MOIST_WEATHER.has(condition(day))
            && !PEST_MOIST_WEATHER.has(condition(day - 1));
    return false;
}

function firstRecoveryDay(world, event, today) {
    for (let day = event.activeFromDay; day <= today; day++) {
        if (recoveryStartsOnDay(world, event, day))
            return day;
    }
    return null;
}

function minimumSettlementDay(event) {
    if (event.recoveryAtDay == null)
        return Number.POSITIVE_INFINITY;
    if (event.type === "pest")
        return event.recoveryAtDay + 2;
    if (event.type === "flood")
        return event.recoveryAtDay + 1;
    return event.recoveryAtDay;
}

function settleIfReady(world, today, slot = "currentEvent") {
    const event = world[slot];
    if (!event || event.phase !== "recovery" || event.readyForSettlementAtDay == null)
        return;
    if (event.impacts.some((impact) => impact.resolvedAtDay == null))
        return;
    const allImpactsResolvedAtDay = event.impacts.reduce((latest, impact) => Math.max(latest, impact.resolvedAtDay), event.recoveryAtDay);
    const earliestSettlementDay = Math.max(
        minimumSettlementDay(event),
        event.readyForSettlementAtDay,
        allImpactsResolvedAtDay,
    );
    if (today < earliestSettlementDay)
        return;
    world.settledEvents.push({ ...clone(event), phase: "settled", settledAtDay: today });
    world[slot] = null;
    if (slot === "currentEvent") world.cooldownUntilDay = today + 8;
}

function advanceEventDay(world, day, slot) {
    const event = world[slot];
    if (event?.phase === "forecast" && day >= event.activeFromDay) {
        event.phase = "active";
        event.activatedAtDay = event.activeFromDay;
    }
    if (event?.phase === "active") {
        const recoveryAtDay = firstRecoveryDay(world, event, day);
        if (recoveryAtDay != null) {
            event.phase = "recovery";
            event.recoveryAtDay = recoveryAtDay;
        }
    }
    settleIfReady(world, day, slot);
}

function advanceNatureDay(world, day) {
    advanceEventDay(world, day, "currentEvent");
    advanceEventDay(world, day, "storyEvent");
    advanceEventDay(world, day, "winterEvent");
    if (world.currentEvent == null && !world.storyEvent && (world.cooldownUntilDay == null || day >= world.cooldownUntilDay)) {
        const candidate = findForecastCandidate(world, day);
        if (candidate) {
            world.currentEvent = {
                eventId: eventIdFor(world, candidate.type, candidate.activeFromDay),
                type: candidate.type,
                region: "public_farm",
                phase: "forecast",
                triggerDays: candidate.triggerDays,
                forecastedAtDay: day,
                activeFromDay: candidate.activeFromDay,
                activatedAtDay: null,
                recoveryAtDay: null,
                readyForSettlementAtDay: null,
                impacts: [],
            };
        }
    }
}

export function advanceNatureWorld(raw, now) {
    const world = ensureWeatherPlan(raw, now);
    if (world.status !== "active")
        return world;
    const today = beijingDayIndex(now);
    if (today < world.activationDay)
        return world;
    if (world.lastAdvancedDay > today)
        throw new NatureContractError("nature_clock_regressed", "nature authority cannot move backwards across Beijing day boundaries");
    if (world.lastAdvancedDay === today) {
        advanceNatureDay(world, today);
        return world;
    }
    for (let day = world.lastAdvancedDay + 1; day <= today; day++) {
        advanceNatureDay(world, day);
        world.lastAdvancedDay = day;
    }
    return world;
}

function requireCurrentEvent(world, eventId) {
    const event = ongoingNatureEvents(world).find(event => event.eventId === eventId);
    if (!event)
        throw new NatureContractError("nature_event_not_current", "the disaster event is not current");
    return event;
}

function registerImpact(event, { farmId, objectId, kind, now }, indexed) {
    if (event.phase !== "active" && event.phase !== "recovery")
        throw new NatureContractError("nature_event_not_active", "only active or recovering disaster events can create gameplay impacts");
    const normalizedFarmId = String(farmId ?? "").trim();
    const normalizedObjectId = String(objectId ?? "").trim();
    const normalizedKind = String(kind ?? "").trim();
    if (!normalizedFarmId || !normalizedObjectId || !IMPACT_KINDS.has(normalizedKind))
        throw new NatureContractError("invalid_nature_impact", "nature impact identity is invalid");
    if (!IMPACT_KINDS_BY_DISASTER[event.type].has(normalizedKind))
        throw new NatureContractError("nature_impact_not_allowed", `${normalizedKind} is not allowed for ${event.type}`);
    const impactId = createHash("sha256")
        .update(`${event.eventId}\u0000${normalizedFarmId}\u0000${normalizedObjectId}\u0000${normalizedKind}`, "utf8")
        .digest("hex")
        .slice(0, 24);
    const existing = indexed ? indexed.get(impactId) : event.impacts.find(impact => impact.impactId === impactId);
    if (existing)
        return { impact: existing, created: false };
    const impact = {
        impactId,
        farmId: normalizedFarmId,
        objectId: normalizedObjectId,
        kind: normalizedKind,
        createdAtDay: beijingDayIndex(now),
        resolvedAtDay: null,
        resolutionKind: null,
        resolutionRef: null,
    };
    event.impacts.push(impact);
    indexed?.set(impactId, impact);
    return { impact, created: true };
}

function resolveImpact(event, { impactId, resolutionKind, resolutionRef, now }, indexed) {
    const id = String(impactId ?? "").trim();
    const impact = indexed ? indexed.get(id) : event.impacts.find(entry => entry.impactId === id);
    if (!impact)
        throw new NatureContractError("nature_impact_not_found", "the disaster impact does not exist");
    const normalizedKind = String(resolutionKind ?? "").trim();
    const normalizedRef = String(resolutionRef ?? "").trim();
    if (!IMPACT_RESOLUTION_KINDS.has(normalizedKind) || !normalizedRef)
        throw new NatureContractError("invalid_nature_resolution", "nature impact resolution requires an approved kind and authority reference");
    if (impact.resolvedAtDay != null) {
        if (impact.resolutionKind !== normalizedKind || impact.resolutionRef !== normalizedRef)
            throw new NatureContractError("nature_resolution_conflict", "nature impact is already bound to another resolution fact");
        return impact;
    }
    impact.resolvedAtDay = beijingDayIndex(now);
    impact.resolutionKind = normalizedKind;
    impact.resolutionRef = normalizedRef;
    return impact;
}

export function registerNatureImpact(raw, request) {
    const world = normalizeNatureWorld(raw);
    const event = requireCurrentEvent(world, String(request.eventId ?? "").trim());
    return { world, ...registerImpact(event, request) };
}

export function resolveNatureImpact(raw, request) {
    const world = normalizeNatureWorld(raw);
    const event = requireCurrentEvent(world, String(request.eventId ?? "").trim());
    return { world, impact: resolveImpact(event, request) };
}

export function applyWinterImpactChanges(raw, eventId, registrations, resolutions) {
    if (registrations.length === 0 && resolutions.length === 0) return raw;
    const world = normalizeNatureWorld(raw);
    const event = requireCurrentEvent(world, eventId);
    const indexed = new Map();
    for (const impact of event.impacts)
        if (!indexed.has(impact.impactId)) indexed.set(impact.impactId, impact);
    for (const request of registrations)
        if (!registerImpact(event, request, indexed).created) throw new Error("winter_impact_episode_conflict");
    for (const request of resolutions)
        resolveImpact(event, request, indexed);
    return world;
}

export function markNatureEventReadyForSettlement(raw, { eventId, now }) {
    const world = normalizeNatureWorld(raw);
    const event = requireCurrentEvent(world, String(eventId ?? "").trim());
    if (event.phase !== "recovery")
        throw new NatureContractError("nature_event_not_recovering", "only a recovering event can be marked ready for settlement");
    event.readyForSettlementAtDay ??= beijingDayIndex(now);
    return world;
}

// Scene reads use the already loaded authority and need only a single day.
export function natureSceneWeather(world, now) {
    if (world?.status !== "active")
        return { season: null, weather: null };
    const day = beijingDayIndex(now);
    const season = ecologicalSeasonForDay(world, day);
    if (!season)
        return { season: null, weather: null };
    if (world.lastAdvancedDay > day)
        throw new NatureContractError("nature_clock_regressed", "nature authority cannot move backwards across Beijing day boundaries");
    const weather = world.weatherPlan.findLast(entry => entry.dayIndex === day)
        ?? plannedWeatherForDay(world, day);
    return { season, weather };
}

export function natureSnapshot(raw, now) {
    const world = advanceNatureWorld(raw, now);
    if (world.status !== "active")
        return { status: "inactive", season: null, weather: null, forecast: [], currentEvent: null };
    const today = beijingDayIndex(now);
    const byDay = weatherMap(world);
    const forecast = [];
    for (let day = today; day <= today + FORECAST_FUTURE_DAYS; day++)
        forecast.push(clone(byDay.get(day) ?? plannedWeatherForDay(world, day)));
    return {
        status: "active",
        season: ecologicalSeasonForDay(world, today),
        weather: forecast[0],
        forecast,
        currentEvent: clone(world.storyEvent && ["active", "recovery"].includes(world.storyEvent.phase)
            ? world.storyEvent : world.currentEvent),
    };
}

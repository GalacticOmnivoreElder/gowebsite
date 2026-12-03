const ACCESS_MARKER = /^\s*GO_(ACCESS|TYPE|CATEGORY)\s*:\s*(.+?)\s*$/i;
const MEMBERS_MARKER = /\[(?:GO\s+)?MEMBERS?\]/i;
const VIDEO_HOSTS = new Set(["meet.google.com", "hangouts.google.com"]);

function asString(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}

function getEventDurationMinutes(startValue, endValue, allDay) {
  if (allDay || !startValue || !endValue) return null;
  const start = new Date(startValue).getTime();
  const end = new Date(endValue).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return Math.round((end - start) / 60000);
}

function getEventFormat(event, joinUrl) {
  if (asString(event.location)) return "In person";
  if (joinUrl || event.conferenceData?.entryPoints?.some((entry) => entry?.entryPointType === "video" && entry?.uri)) {
    return "Google Meet";
  }
  return "Online";
}

export function normalizeAccessValue(value) {
  const normalized = asString(value).toLowerCase();
  return ["member", "members", "community", "private"].includes(normalized)
    ? "members"
    : "public";
}

export function getEventMarkers(event = {}) {
  const description = asString(event.description);
  const lines = description.split(/\r?\n/);
  const markers = {};

  for (const line of lines) {
    const match = line.match(ACCESS_MARKER);
    if (!match) continue;
    markers[match[1].toLowerCase()] = match[2].trim();
  }

  return markers;
}

export function stripGoMetadata(value = "") {
  return asString(value)
    .split(/\r?\n/)
    .filter((line) => !ACCESS_MARKER.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function getEventAccess(event = {}, source = "public") {
  if (source === "members") return "members";

  const markers = getEventMarkers(event);
  if (markers.access) return normalizeAccessValue(markers.access);
  if (event.extendedProperties?.shared?.goAccess) {
    return normalizeAccessValue(event.extendedProperties.shared.goAccess);
  }
  if (event.extendedProperties?.private?.goAccess) {
    return normalizeAccessValue(event.extendedProperties.private.goAccess);
  }
  if (MEMBERS_MARKER.test(asString(event.summary))) return "members";

  return "public";
}

export function getEventCategory(event = {}) {
  const markers = getEventMarkers(event);
  const category = markers.type || markers.category;
  if (category) return category.toLowerCase().replace(/\s+/g, "-");

  const title = asString(event.summary).toLowerCase();
  if (title.includes("community")) return "community";
  if (title.includes("mentor")) return "mentorship";
  if (title.includes("workshop")) return "workshop";
  if (title.includes("match")) return "collaboration";
  return "go-event";
}

export function getVideoJoinUrl(event = {}) {
  const entryPoint = event.conferenceData?.entryPoints?.find(
    (entry) => entry?.entryPointType === "video" && entry?.uri
  );
  const candidate = entryPoint?.uri || event.hangoutLink;
  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" || !VIDEO_HOSTS.has(url.hostname)) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizeCalendarEvent(event = {}, { source = "public", timezone = "Europe/Skopje" } = {}) {
  const startValue = event.start?.dateTime || event.start?.date || null;
  const endValue = event.end?.dateTime || event.end?.date || startValue;
  if (!event.id || !startValue) return null;

  const access = getEventAccess(event, source);
  const joinUrl = getVideoJoinUrl(event);
  const allDay = Boolean(event.start?.date && !event.start?.dateTime);
  const description = stripGoMetadata(event.description);
  const title = asString(event.summary, "GO Event");
  const location = asString(event.location) || null;

  return {
    id: asString(event.id),
    seriesId: asString(event.recurringEventId) || null,
    title,
    subject: title,
    description,
    start: startValue,
    end: endValue,
    allDay,
    timezone: event.start?.timeZone || timezone,
    location,
    format: getEventFormat(event, joinUrl),
    durationMinutes: getEventDurationMinutes(startValue, endValue, allDay),
    htmlLink: access === "public" && /^https:\/\/calendar\.google\.com\//i.test(asString(event.htmlLink))
      ? event.htmlLink
      : null,
    status: asString(event.status, "confirmed").toLowerCase(),
    access,
    category: getEventCategory(event),
    hasJoinLink: Boolean(joinUrl),
    joinAvailable: access === "public" && Boolean(joinUrl),
    ...(access === "public" && joinUrl ? { joinUrl } : {}),
    source,
  };
}

export function getEventTimestamp(event) {
  const value = typeof event?.start === "string"
    ? event.start
    : event?.start?.dateTime || event?.start?.date;
  const timestamp = value ? new Date(value).getTime() : Number.POSITIVE_INFINITY;
  return Number.isFinite(timestamp) ? timestamp : Number.POSITIVE_INFINITY;
}

export function getZonedDayWindow(value = new Date(), timezone = "Europe/Skopje") {
  const now = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(now.getTime())) throw new RangeError("A valid date is required.");

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const localParts = (date) => Object.fromEntries(
    formatter.formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );
  const toUtc = (parts) => {
    const target = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour || 0, parts.minute || 0, parts.second || 0);
    let candidate = target;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const actual = localParts(new Date(candidate));
      const represented = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour || 0, actual.minute || 0, actual.second || 0);
      const corrected = target - (represented - candidate);
      if (corrected === candidate) break;
      candidate = corrected;
    }
    return new Date(candidate);
  };

  const today = localParts(now);
  const startParts = { ...today, hour: 0, minute: 0, second: 0 };
  const tomorrow = new Date(Date.UTC(today.year, today.month - 1, today.day + 1));
  const endParts = {
    year: tomorrow.getUTCFullYear(),
    month: tomorrow.getUTCMonth() + 1,
    day: tomorrow.getUTCDate(),
    hour: 0,
    minute: 0,
    second: 0,
  };

  return {
    start: toUtc(startParts),
    end: toUtc(endParts),
    dateKey: `${today.year}-${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`,
  };
}

export function getUniqueEventSeries(events = []) {
  const series = new Map();

  for (const event of events) {
    const key = event.seriesId ? `series:${event.seriesId}` : `event:${event.id}`;
    const existing = series.get(key);
    if (existing) {
      existing.occurrenceCount += 1;
      continue;
    }
    series.set(key, { ...event, occurrenceCount: 1 });
  }

  return [...series.values()];
}

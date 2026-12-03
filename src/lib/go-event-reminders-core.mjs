import { createHash } from "node:crypto";

export function goEventReminderDocumentId(userId, eventId) {
  if (!userId || !eventId) throw new TypeError("A recipient and event are required.");
  return createHash("sha256")
    .update(`go-event-reminder:v1:${userId}:${eventId}`)
    .digest("hex");
}

export function buildGoEventReminderNotification(userId, event) {
  const eventId = String(event?.id || "").trim();
  const title = String(event?.title || "GO event").trim();
  const startsAt = new Date(event?.start || "");
  const timezone = String(event?.timezone || "Europe/Skopje").trim();
  if (!userId || !eventId || eventId.length > 200 || !Number.isFinite(startsAt.getTime())) {
    throw new TypeError("A valid recipient and timed GO event are required.");
  }

  let displayTimeZone = timezone || "Europe/Skopje";
  try {
    new Intl.DateTimeFormat("en", { timeZone: displayTimeZone }).format(startsAt);
  } catch {
    displayTimeZone = "Europe/Skopje";
  }

  const time = new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: displayTimeZone,
  }).format(startsAt);

  return {
    recipientUserId: userId,
    type: "event_reminder",
    sourceId: eventId,
    title: `Reminder: ${title} is today`,
    message: `Starts at ${time} (${displayTimeZone}). Open GO Events for the briefing and joining options.`,
    actionUrl: `/events?eventId=${encodeURIComponent(eventId)}`,
  };
}

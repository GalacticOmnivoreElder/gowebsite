import { getGoEventForPage, getUpcomingGoEvents } from "@/lib/go-events-server";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const eventId = new URL(request.url).searchParams.get("eventId");
    const [payload, linkedEvent] = await Promise.all([
      getUpcomingGoEvents(),
      eventId ? getGoEventForPage(eventId) : Promise.resolve(null),
    ]);
    return Response.json(eventId ? { ...payload, linkedEvent } : payload, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("GO Events calendar unavailable:", error);
    const status = error?.code === "GO_EVENTS_CALENDAR_NOT_CONFIGURED" ? 503 : error?.status || 502;
    return Response.json(
      {
        error: "GO Events are temporarily unavailable.",
        code: error?.code || "GO_EVENTS_UNAVAILABLE",
        events: [],
        nextEvent: null,
        timezone: "Europe/Skopje",
        configured: false,
      },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }
}

import { NextResponse } from "next/server";

import { verifyGithubActionsOidcToken } from "@/lib/githubActionsOidc";
import { processGoEventReminders } from "@/lib/go-event-reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const OIDC_AUDIENCE =
  "https://www.galacticomnivore.com/api/cron/go-event-reminders";
const OIDC_WORKFLOW_REF =
  "GalacticOmnivoreElder/gowebsite/.github/workflows/go-event-reminders.yml@refs/heads/prod";

async function authorized(request) {
  const authorization = request.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (secret && authorization === `Bearer ${secret}`) return true;
  if (!authorization?.startsWith("Bearer ")) return false;

  return verifyGithubActionsOidcToken(authorization.slice("Bearer ".length), {
    audience: OIDC_AUDIENCE,
    workflowRef: OIDC_WORKFLOW_REF,
  });
}

async function run(request) {
  if (!(await authorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    return NextResponse.json(await processGoEventReminders());
  } catch (error) {
    console.error("go_event_reminders_failed", {
      code: error?.code || error?.name || "unknown",
      message: String(error?.message || "Unknown reminder worker error").slice(0, 400),
    });
    return NextResponse.json(
      { error: "GO event reminders could not be processed" },
      { status: 503 }
    );
  }
}

export const GET = run;
export const POST = run;

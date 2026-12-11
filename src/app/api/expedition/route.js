import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { getRequestUser } from "@/lib/auth-utils";
import { hasCompletedNotice } from "@/lib/expedition-notice.mjs";

export async function GET(request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({}, { status: 401 });
  const [signal, profile, learning, cv] = await adminDb.getAll(
    ...["expedition_logs", "user_profiles", "omnivore_progress", "go_cvs"].map(name => adminDb.collection(name).doc(user.uid))
  );
  return NextResponse.json({
    displayName: profile.data()?.display_name || user.name || null,
    origin: signal.data()?.originLogged ? { planet: signal.data().planet, story: signal.data().story, goal: signal.data().goal, beacon: signal.data().beacon === true } : null,
    signal: signal.data()?.signal === true,
    onboarding: profile.data()?.onboarding_completed === true,
    learning: Boolean(learning.data()?.completedLessons?.length),
    noticeCompleted: hasCompletedNotice(learning.data()?.completedLessons),
    passport: cv.data()?.status === "active",
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({}, { status: 401 });
  await adminDb.collection("expedition_logs").doc(user.uid).set({ signal: true }, { merge: true });
  return NextResponse.json({ ok: true });
}

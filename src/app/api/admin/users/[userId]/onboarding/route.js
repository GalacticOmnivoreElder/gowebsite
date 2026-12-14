import { adminDb } from "@/lib/firebase-admin";
import { getRequestUser } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const reply = (value, status = 200) => Response.json(value, { status, headers: noStore });
const safeText = (value, max = 1000) => typeof value === "string" ? value.trim().slice(0, max) : "";
const safeList = (value) => Array.isArray(value)
  ? value.slice(0, 25).map((item) => safeText(item, 160)).filter(Boolean) : [];

export async function GET(request, { params }) {
  try {
    const admin = await getRequestUser(request);
    if (!admin) return reply({ error: "Sign in with a verified admin account." }, 401);
    if (admin.admin !== true) return reply({ error: "Admin access is required." }, 403);
    const { userId } = await params;
    if (typeof userId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(userId)) {
      return reply({ error: "Invalid user ID." }, 400);
    }
    const snapshot = await adminDb.collection("user_profiles").doc(userId).get();
    const profile = snapshot.exists ? snapshot.data() : null;
    if (!profile || profile.onboarding_completed !== true ||
        profile.consent_share_with_admins !== true || profile.consent_store_data !== true) {
      return reply({ status: "unavailable" });
    }
    return reply({
      status: "available",
      onboarding: {
        primaryRole: safeText(profile.primary_role, 160),
        skills: safeList(profile.skills),
        currentGoal: safeText(profile.current_goal),
        availability: ["available", "unavailable"].includes(profile.availability_status)
          ? profile.availability_status : "",
        timeCommitment: profile.availability_status === "available"
          ? safeText(profile.preferred_time_commitment, 80) : "",
        lookingFor: [
          ["looking_for_projects", "Projects"],
          ["looking_for_paid_work", "Paid work"],
          ["looking_for_team", "A team"],
          ["looking_for_mentorship", "Mentorship"],
          ["looking_for_jobs", "Jobs"],
        ].filter(([key]) => profile[key] === true).map(([, label]) => label),
        canHelpWith: safeList(profile.can_help_with),
        needsHelpWith: safeList(profile.needs_help_with),
        blocker: profile.is_blocked === true ? safeText(profile.blocker_description, 1600) : "",
      },
    });
  } catch {
    return reply({ error: "Couldn't load the onboarding answers. Try again." }, 500);
  }
}

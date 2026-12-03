import { adminDb } from "@/lib/firebase-admin";
import { getRequestUser } from "@/lib/auth-utils";
import { notifyDiscordProfileChange } from "@/lib/discord-profile-sync";
import { MENTOR_STATUSES } from "@/lib/mentor-profiles";
import { resolveMembershipRecord } from "@/lib/membership-access.mjs";

function toIso(value) {
  if (!value) return null;
  if (typeof value?.toDate === "function") return value.toDate().toISOString();
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

async function requireAdmin(request) {
  const adminUser = await getRequestUser(request);
  if (!adminUser) return { error: "No token provided", status: 401 };
  if (!adminUser.admin) return { error: "Not an admin", status: 403 };
  return { adminUser };
}

// GET /api/admin/users
// Returns every user in a single server-side read (adminDb bypasses client
// Firestore rules). Use the shared provider-aware access resolver so Whop,
// legacy Polar, paid-through dates, and manual grants match site permissions.
export async function GET(request) {
  try {
    const gate = await requireAdmin(request);
    if (gate.error) return Response.json({ error: gate.error }, { status: gate.status });

    const snapshot = await adminDb.collection("users").get();

    const users = snapshot.docs.map((doc) => {
      const data = doc.data();
      const membership = resolveMembershipRecord(data);
      const isMember = membership.active;
      const manualTier = ["member", "mentor", "company"].includes(data.manualMembership?.tier) ? data.manualMembership.tier : null;
      const paidTier = membership.provider === "whop" ? membership.tier : data.membershipTier;
      const ranks = { member: 1, mentor: 2, company: 3 };
      const displayedTier = (ranks[manualTier] || 0) > (isMember ? (ranks[paidTier] || 0) : 0) ? manualTier : paidTier;
      const membershipTier = ["member", "mentor", "company"].includes(
        displayedTier
      )
        ? displayedTier
        : null;
      return {
        id: doc.id,
        name: data.name || data.displayName || data.username || "N/A",
        email: data.email || "N/A",
        joined: toIso(data.createdAt),
        isAdmin: data.admin === true,
        isMember: isMember || ["member", "mentor", "company"].includes(data.manualMembership?.tier),
        hasProviderAccess: isMember,
        providerMembershipTier: paidTier || null,
        manualMembershipTier: data.manualMembership?.tier || null,
        membershipTier,
        membershipProvider: membership.provider,
        subscriptionStatus: membership.provider === "whop" && membership.willRenew === false
          ? "canceled" : membership.status,
        subscriptionEndsAt: toIso(membership.endsAt),
        willRenew: membership.willRenew ?? null,
        mentorStatus: MENTOR_STATUSES.includes(data.mentorStatus) ? data.mentorStatus : "none",
        legacyMentorAccess: data.legacyMentorAccess === true,
        mentorPublicProfileEnabled: data.mentorPublicProfileEnabled === true,
      };
    });

    // Newest first when we know when they joined.
    users.sort((a, b) => (b.joined || "").localeCompare(a.joined || ""));

    return Response.json({ users });
  } catch (error) {
    console.error("Error fetching admin users:", error);
    return Response.json({ error: "Failed to fetch users" }, { status: 500 });
  }
}

// PUT /api/admin/users  { userId, activeMember?, membershipTier?, mentorStatus?, mentorPublicProfileEnabled? }
// Manual membership override for admins, written to the Polar user-doc model.
export async function PUT(request) {
  try {
    const gate = await requireAdmin(request);
    if (gate.error) return Response.json({ error: gate.error }, { status: gate.status });

    const { userId, activeMember, membershipTier, mentorStatus, mentorPublicProfileEnabled, manualMembershipTier, legacyMentorAccess, reason: reasonInput } = await request.json();
    const hasManualMembership = manualMembershipTier !== undefined;
    const hasActiveMember = typeof activeMember === "boolean";
    const hasMembershipTier = membershipTier !== undefined;
    const hasMentorStatus = mentorStatus !== undefined;
    const hasMentorVisibility = typeof mentorPublicProfileEnabled === "boolean";
    const hasLegacyMentorAccess = typeof legacyMentorAccess === "boolean";

    if (!userId || (!hasActiveMember && !hasMembershipTier && !hasMentorStatus && !hasMentorVisibility && !hasManualMembership && !hasLegacyMentorAccess)) {
      return Response.json(
        { error: "userId and an account update are required" },
        { status: 400 }
      );
    }

    if (
      hasMembershipTier &&
      !["member", "mentor", "company"].includes(membershipTier)
    ) {
      return Response.json(
        { error: "membershipTier must be member, mentor or company" },
        { status: 400 }
      );
    }
    if (hasManualMembership && manualMembershipTier !== null && !["member", "mentor", "company"].includes(manualMembershipTier)) {
      return Response.json({ error: "Invalid manual membership tier" }, { status: 400 });
    }
    if (hasMentorStatus && !MENTOR_STATUSES.includes(mentorStatus)) {
      return Response.json({ error: "mentorStatus is not supported" }, { status: 400 });
    }
    if (hasLegacyMentorAccess && legacyMentorAccess && hasMentorStatus && mentorStatus !== "approved") {
      return Response.json({ error: "Legacy mentor access requires approved status" }, { status: 400 });
    }

    const reason = String(reasonInput || "").trim().slice(0, 2000);
    if (!reason) return Response.json({ error: "A reason is required for account control changes" }, { status: 400 });
    const userRef = adminDb.collection("users").doc(userId);
    const existing = await userRef.get();
    if (!existing.exists) return Response.json({ error: "User not found" }, { status: 404 });
    const previous = existing.data();
    if ((hasActiveMember || hasMembershipTier) && resolveMembershipRecord(previous).provider === "whop") {
      return Response.json({ error: "This membership is managed by Whop. Use Billing or Whop support to change it; the manual controls only affect legacy or staff-granted access." }, { status: 409 });
    }
    if (hasMentorVisibility && mentorPublicProfileEnabled) {
      const effectiveStatus = hasMentorStatus ? mentorStatus : previous.mentorStatus || "none";
      if (effectiveStatus !== "approved") {
        return Response.json({ error: "Only approved mentors can have a public profile" }, { status: 409 });
      }
    }

    const now = new Date();
    const update = { updatedAt: now };

    if (hasManualMembership) {
      update.manualMembership = manualMembershipTier ? { tier: manualMembershipTier, grantedBy: gate.adminUser.uid, grantedAt: now } : null;
    }

    if (hasActiveMember || hasMembershipTier) {
      update.membershipOverrideBy = gate.adminUser.uid;
      update.membershipOverrideAt = now;
    }

    if (hasActiveMember) {
      update.activeMember = activeMember;
      update.subscriptionStatus = activeMember ? "active" : "revoked";
      update.willRenew = activeMember;
      update.subscriptionEndsAt = activeMember ? null : now;
    }
    if (hasMembershipTier) {
      update.membershipTier = membershipTier;
    }
    if (hasMentorStatus) {
      update.mentorStatus = mentorStatus;
      update.mentorStatusUpdatedBy = gate.adminUser.uid;
      update.mentorStatusUpdatedAt = now;
      if (mentorStatus !== "approved") {
        update.mentorPublicProfileEnabled = false;
        update.legacyMentorAccess = false;
      }
    }
    if (hasLegacyMentorAccess) {
      update.legacyMentorAccess = legacyMentorAccess;
      if (legacyMentorAccess) {
        update.mentorStatus = "approved";
        update.mentorStatusUpdatedBy = gate.adminUser.uid;
        update.mentorStatusUpdatedAt = now;
      }
    }
    if (hasMentorVisibility) update.mentorPublicProfileEnabled = mentorPublicProfileEnabled;

    await userRef.set(
      update,
      { merge: true }
    );
    await adminDb.collection("admin_audit_events").add({
      action: hasManualMembership ? "account.manual_membership_updated" : hasActiveMember || hasMembershipTier ? (hasMentorStatus || hasMentorVisibility ? "account.controls_updated" : "account.entitlement_override_updated") : "mentor.account_controls_updated",
      actorId: gate.adminUser.uid,
      target: { type: "user", id: userId },
      targetUserId: userId,
      previousValue: {
        manualMembership: previous.manualMembership || null,
        activeMember: previous.activeMember === true,
        membershipTier: previous.membershipTier || null,
        mentorStatus: previous.mentorStatus || "none",
        legacyMentorAccess: previous.legacyMentorAccess === true,
        mentorPublicProfileEnabled: previous.mentorPublicProfileEnabled === true,
      },
      newValue: {
        manualMembership: hasManualMembership ? update.manualMembership : previous.manualMembership || null,
        activeMember: hasActiveMember ? activeMember : previous.activeMember === true,
        membershipTier: hasMembershipTier ? membershipTier : previous.membershipTier || null,
        mentorStatus: update.mentorStatus || previous.mentorStatus || "none",
        legacyMentorAccess: update.legacyMentorAccess ?? (previous.legacyMentorAccess === true),
        mentorPublicProfileEnabled: update.mentorPublicProfileEnabled ?? (hasMentorVisibility ? mentorPublicProfileEnabled : previous.mentorPublicProfileEnabled === true),
      },
      reason,
      createdAt: now,
    });

    await notifyDiscordProfileChange(userId);
    return Response.json({
      success: true,
      userId,
      ...(hasManualMembership ? { manualMembershipTier } : {}),
      ...(hasActiveMember ? { activeMember } : {}),
      ...(hasMembershipTier ? { membershipTier } : {}),
      ...(hasMentorStatus ? { mentorStatus } : {}),
      ...(hasLegacyMentorAccess ? { legacyMentorAccess } : {}),
      ...(hasMentorVisibility ? { mentorPublicProfileEnabled } : {}),
    });
  } catch (error) {
    console.error("Error updating user membership:", error);
    return Response.json({ error: "Failed to update account" }, { status: 500 });
  }
}

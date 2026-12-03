import { hasMentorAddon } from "@/lib/go-policy";
import { getEffectiveMembership } from "@/lib/auth-utils";

export function hasCommunityContentAccess(userData = {}, { admin = false, now = new Date() } = {}) {
  const membership = getEffectiveMembership(userData, { admin, now });
  return membership.activeMember === true;
}

export function hasResourceAccess(resourceId, userData = {}, options = {}) {
  if (hasCommunityContentAccess(userData, options)) return true;
  return (
    typeof resourceId === "string" &&
    Array.isArray(userData.unlockedPackages) &&
    userData.unlockedPackages.includes(resourceId)
  );
}

export function hasAssetContributionAccess(userData = {}, options = {}) {
  if (!hasCommunityContentAccess(userData, options)) return false;
  return options.admin === true || getEffectiveMembership(userData, options).membershipTier !== "mentor" || hasMentorToolAccess(userData, options);
}

export function hasMentorToolAccess(userData = {}, { admin = false, now = new Date() } = {}) {
  if (admin) return true;
  if (userData.mentorStatus === "approved" && userData.legacyMentorAccess === true) return true;
  const membership = getEffectiveMembership(userData, { now });
  return (
    membership.activeMember === true &&
    (membership.membershipTier === "mentor" || (membership.membershipTier === "company" && hasMentorAddon(userData, now))) &&
    userData.mentorStatus === "approved"
  );
}

// Reserve the two known QA display names in this directory only.
const QA_NAMES = new Set(["test1", "test 2"]);
const PLACEHOLDERS = new Set(["guest", "go explorer"]);

export function isGalaxyProfilePublic(user, cv) {
  if (!user || user.profilePrivacy === "private") return false;
  return cv ? cv.status === "active" && cv.visibility_public === true : user.profilePrivacy === "public";
}

export function galaxyName(user, cv, account) {
  if (!isGalaxyProfilePublic(user, cv) || !account || account.disabled) return null;
  if (!account.email && !account.phoneNumber && !account.providerData?.length) return null;
  const providers = account.providerData?.map(provider => provider.providerId) ?? [];
  if (providers.includes("password") && !providers.some(provider => provider !== "password" && provider !== "anonymous") && account.emailVerified !== true) return null;
  if (user.isTest === true || user.isTestAccount === true || user.accountType === "test") return null;
  const name = typeof user.username === "string" ? user.username.trim() : "";
  const key = name.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
  if (!key || QA_NAMES.has(key)) return null;
  if (PLACEHOLDERS.has(key) && !cv && !publicGalaxyBio(user) &&
      !user.skills?.some?.(skill => typeof skill === "string" && skill.trim())) return null;
  return name;
}

export function publicGalaxyBio(user) {
  if (typeof user.bio !== "string" || (!user.profileEditedAt && user.bio.length > 150)) return null;
  return user.bio.trim().slice(0, 150) || null;
}

export function galaxyInitials(value) {
  const words = value.trim().split(/\s+/u).slice(0, 2);
  return words.map(word => Array.from(word)[0] || "").join("").toUpperCase() || "GO";
}

export function searchGalaxy(profiles, query) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return profiles.filter(profile => {
    const text = [profile.name, profile.planet, ...profile.skills].filter(Boolean).join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

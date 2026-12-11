export function isGalaxyProfilePublic(user, cv) {
  if (!user || user.profilePrivacy === "private") return false;
  return cv ? cv.status === "active" && cv.visibility_public === true : user.profilePrivacy === "public";
}

export function searchGalaxy(profiles, query) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return profiles.filter(profile => {
    const text = [profile.name, profile.planet, ...profile.skills].filter(Boolean).join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

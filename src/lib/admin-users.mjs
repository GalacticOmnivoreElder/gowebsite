export const emptyAdminUserFilters = { uid: "", name: "", email: "", joinedFrom: "", joinedTo: "", role: "all", status: "all", tier: "all", mentor: "all", visibility: "all" };

export function adminUserMembershipStatus(user) {
  return user.isMember ? String(user.subscriptionStatus || "Active") : "Inactive";
}

export function filterAdminUsers(users, filters, formatJoinedDay) {
  const uid = filters.uid.trim();
  const name = filters.name.trim().toLowerCase();
  const email = filters.email.trim().toLowerCase();
  return users.filter((user) => {
    if (uid && user.id !== uid) return false;
    if (!String(user.name || "").toLowerCase().includes(name)) return false;
    if (!String(user.email || "").toLowerCase().includes(email)) return false;
    if (filters.joinedFrom || filters.joinedTo) {
      const day = formatJoinedDay(user.joined);
      if (!day || (filters.joinedFrom && day < filters.joinedFrom) || (filters.joinedTo && day > filters.joinedTo)) return false;
    }
    return (filters.role === "all" || (user.isAdmin ? "admin" : "user") === filters.role)
      && (filters.status === "all" || adminUserMembershipStatus(user) === filters.status)
      && (filters.tier === "all" || (user.membershipTier || "unassigned") === filters.tier)
      && (filters.mentor === "all" || (user.mentorStatus || "none") === filters.mentor)
      && (filters.visibility === "all" || (user.mentorPublicProfileEnabled === true ? "public" : "hidden") === filters.visibility);
  });
}

function loadFailure(code, message) {
  return Object.assign(new Error(message), { code });
}

export async function loadAdminUsers(auth, request = fetch) {
  await auth.authStateReady();
  const user = auth.currentUser;
  const signIn = () => loadFailure("sign-in", "Your session expired. Sign in again to load users.");
  if (!user || user.isAnonymous) throw signIn();

  const read = async (forceRefresh) => {
    const token = await user.getIdToken(forceRefresh);
    if (auth.currentUser?.uid !== user.uid) throw signIn();
    return request("/api/admin/users", {
      cache: "no-store",
      headers: { Authorization: "Bearer " + token },
    });
  };
  let response = await read(false);
  if (response.status === 401) response = await read(true);
  if (response.status === 401) {
    const { signInProvider, claims } = await user.getIdTokenResult();
    if (signInProvider === "password" && claims.email_verified !== true) {
      throw loadFailure("verify-email", "Verify your email address before loading users.");
    }
    throw signIn();
  }
  if (response.status === 403) throw loadFailure("forbidden", "This account does not have permission to view users.");
  if (!response.ok) throw loadFailure("unavailable", "Could not load users. Try Refresh.");
  const data = await response.json();
  if (auth.currentUser?.uid !== user.uid) throw signIn();
  if (!Array.isArray(data?.users)) throw loadFailure("unavailable", "Could not load users. Try Refresh.");
  return data.users;
}

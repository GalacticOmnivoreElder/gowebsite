const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("src/app/api/admin/users/[userId]/onboarding/route.js", "utf8")
  .replace(/^import .*;$/gm, "")
  .replace(/^export /gm, "");
const consented = { onboarding_completed: true, consent_share_with_admins: true, consent_store_data: true };
function setup(user, profile) {
  const accesses = [];
  const GET = vm.runInNewContext(source + "\nGET;", {
    Response,
    getRequestUser: async () => user,
    adminDb: { collection(name) { return { doc(id) { accesses.push([name, id]); return {
      get: async () => ({ exists: Boolean(profile), data: () => profile }),
    }; } }; } },
  });
  return { accesses, get: (userId) => GET({}, { params: Promise.resolve({ userId }) }) };
}

test("A verified admin is required before reading a target profile", async () => {
  for (const [user, status] of [[null, 401], [{ admin: false }, 403], [{ admin: "true" }, 403]]) {
    const api = setup(user, consented);
    assert.equal((await api.get("example")).status, status);
    assert.equal(api.accesses.length, 0);
  }
});
test("Malformed IDs are rejected without a database read", async () => {
  const api = setup({ admin: true }, consented);
  assert.equal((await api.get("foo/bar")).status, 400);
  assert.equal(api.accesses.length, 0);
});
test("Absent, incomplete, and non-consenting users are not exposed", async () => {
  for (const p of [null, {}, { ...consented, onboarding_completed: false }, { ...consented, consent_share_with_admins: false }, { ...consented, consent_store_data: false }]) {
    const api = setup({ admin: true }, p);
    const res = await api.get("example");
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await res.json(), { status: "unavailable" });
  }
});
test("Reads one profile and returns only allowlisted support answers", async () => {
  const api = setup({ admin: true }, { ...consented,
    current_goal: "Learn level design", primary_role: "Designer", skills: ["Unity", {}],
    looking_for_team: true, needs_help_with: ["Feedback"], is_blocked: true, blocker_description: "Need testers",
    email: "private@example.com", location: "private", discord_username: "private", bedtime: "private",
  });
  const res = await api.get("example");
  const d = await res.json();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(api.accesses, [["user_profiles", "example"]]);
  assert.equal(d.onboarding.currentGoal, "Learn level design");
  assert.deepEqual(d.onboarding.skills, ["Unity"]);
  assert.deepEqual(d.onboarding.lookingFor, ["A team"]);
  assert.deepEqual(d.onboarding.needsHelpWith, ["Feedback"]);
  assert.equal(d.onboarding.blocker, "Need testers");
  assert.doesNotMatch(JSON.stringify(d), /private/);
});

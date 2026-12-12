import assert from "node:assert/strict";
import test from "node:test";
import { emptyAdminUserFilters as blank, filterAdminUsers, loadAdminUsers } from "../../src/lib/admin-users.mjs";

const rows = [
  {id:"ExactUID", name:"Demo Admin", email:"owner@example.test", joined:"2026-12-12", isAdmin:true, isMember:true, subscriptionStatus:"active", membershipTier:"mentor", mentorStatus:"approved", mentorPublicProfileEnabled:true},
  {id:"SecondUID", name:"Demo User", email:"member@example.test", joined:null},
];
const select = (filters = {}) => filterAdminUsers(rows, {...blank, ...filters}, (day) => day).map(({id}) => id);
test("all users show with filters cleared, including users without a join date", () => {
  assert.deepEqual(select(), ["ExactUID", "SecondUID"]);
  assert.deepEqual(select({ uid: "  ExactUID " }), ["ExactUID"]);
  assert.deepEqual(select({ uid: "exactuid" }), []);
});
test("all filter types can narrow the loaded list", () => {
  for (const filters of [
    { name:" ADMIN " }, { email:" OWNER@ " }, { joinedFrom:"2026-12-12" },
    { joinedTo:"2026-12-12" }, { role:"admin" }, { status:"active" },
    { tier:"mentor" }, { mentor:"approved" }, { visibility:"public" },
  ]) assert.deepEqual(select(filters), ["ExactUID"]);
  assert.deepEqual(select({ role:"admin", name:"user" }), []);
  assert.deepEqual(select({ joinedFrom:"2026-12-13" }), []);
});
function setup(statuses, authResult = { signInProvider: "google.com", claims: {} }) {
  const calls = [];
  const user = {
    uid:"fixture",
    async getIdToken(force) { calls.push(force); return force ? "fresh" : "cached"; },
    async getIdTokenResult() { return authResult; },
  };
  const auth = { currentUser:null, async authStateReady() { this.currentUser = user; } };
  const request = async (path, options) => {
    assert.equal(path,"/api/admin/users");
    assert.equal(options.cache,"no-store");
    assert.equal(options.headers.Authorization,calls.at(-1) ? "Bearer fresh" : "Bearer cached");
    const status = statuses.shift();
    return {status, ok:status === 200, json: async () => ({users:rows})};
  };
  return { calls, auth, request };
}
test("waits for auth readiness and recovers the users list after one stale token", async () => {
  const {calls, auth, request} = setup([401, 200]);
  assert.equal(await loadAdminUsers(auth, request), rows);
  assert.deepEqual(calls, [false, true]);
});
test("keeps unverified password sessions behind verification", async () => {
  const {calls, auth, request} = setup([401, 401], {signInProvider:"password", claims:{email_verified:false}});
  await assert.rejects(loadAdminUsers(auth, request), {code:"verify-email"});
  assert.deepEqual(calls, [false, true]);
});
test("a forbidden or failed request is not treated as empty filter results", async () => {
  for (const [status, code] of [[403,"forbidden"], [500,"unavailable"]]) {
    const {calls, auth, request} = setup([status]);
    await assert.rejects(loadAdminUsers(auth, request), {code});
    assert.deepEqual(calls, [false]);
  }
});
test("rejects a success response missing the actual users list", async () => {
  const {auth} = setup([]);
  await assert.rejects(loadAdminUsers(auth, async () => ({status:200, ok:true, json:async () => ({})})), {code:"unavailable"});
});

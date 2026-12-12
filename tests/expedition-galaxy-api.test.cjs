const assert = require("node:assert/strict");
const test = require("node:test");
const { loadSourceModule } = require("./helpers/load-source-module.cjs");
const { NextResponse } = require("./helpers/route-test-utils.cjs");

const { galaxyName, isGalaxyProfilePublic, publicGalaxyBio } = loadSourceModule("src/lib/expedition-galaxy.mjs", ["galaxyName", "isGalaxyProfilePublic", "publicGalaxyBio"]);
const project = (row, fields) => Object.fromEntries(fields.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]]));
const snapshot = (id, row, fields) => ({ id, exists: row !== undefined, data: () => row && project(row, fields) });

test("orbit lists explicitly public profiles past the old cap and withholds private and opted-out data", async () => {
  const seed = {
    users: {
      ...Object.fromEntries(Array.from({ length: 125 }, (_, i) => ["guest-" + i, { username: "Pilot " + i, profilePrivacy: "public", email: "not-listed@example.test" }])),
      published: { username: "Published", profilePrivacy: "public", skills: ["Audio", null], bio: "Makes sound for games.", email: "not-listed@example.test" },
      draft: { username: "Draft", profilePrivacy: "public" },
      hidden: { username: "Hidden", profilePrivacy: "private" },
      optedOut: { username: "Opted Out", profilePrivacy: "public", email: "not-listed@example.test" },
      unmarked: { username: "Unmarked" },
      placeholder: { username: "Guest", profilePrivacy: "public" },
      qa: { username: "Test 2", profilePrivacy: "public" },
      deleted: { username: "Deleted account", profilePrivacy: "public" },
      anonymous: { username: "Another guest", profilePrivacy: "public" },
      disabled: { username: "Disabled account", profilePrivacy: "public" },
      unverified: { username: "Unverified account", profilePrivacy: "public" },
      viaPassport: { username: "Via Passport" },
    },
    go_cvs: {
      published: { status: "active", visibility_public: true },
      draft: { status: "draft", visibility_public: true },
      hidden: { status: "active", visibility_public: true },
      optedOut: { status: "active", visibility_public: true },
      viaPassport: { status: "active", visibility_public: true },
    },
    expedition_logs: {
      published: { beacon: true, planet: "Europa", story: "not listed" },
      hidden: { beacon: true, planet: "Not listed" },
      optedOut: { beacon: false, planet: "Not listed" },
    },
  };
  const adminDb = {
    collection(name) {
      return {
        doc: id => ({ name, id }),
        where(key, op, value) {
          assert.equal(op, "==");
          return { select: (...fields) => ({ get: async () => ({ docs: Object.entries(seed[name]).filter(([, row]) => row[key] === value).map(([id, row]) => snapshot(id, row, fields)) }) }) };
        },
      };
    },
    async getAll(...refs) {
      const { fieldMask } = refs.pop();
      assert.ok(refs.length <= 100);
      return refs.map(({ name, id }) => snapshot(id, seed[name][id], fieldMask));
    },
  };
  const adminAuth = { async getUsers(ids) {
    assert.ok(ids.length <= 100);
    return { users: ids.filter(({ uid }) => uid !== "deleted").map(({ uid }) => ({
      uid,
      disabled: uid === "disabled",
      emailVerified: uid !== "unverified",
      providerData: uid === "anonymous" ? [] : [{ providerId: "password" }],
    })) };
  } };
  const { GET } = loadSourceModule("src/app/api/expedition/orbit/route.js", ["GET"], { stripImports: true, sandbox: { NextResponse, adminDb, adminAuth, galaxyName, isGalaxyProfilePublic, publicGalaxyBio } });
  const res = await GET();
  const pilots = JSON.parse(JSON.stringify((await res.json()).pilots));
  assert.equal(res.headers["Cache-Control"], "no-store");
  assert.equal(pilots.length, 128);
  assert.ok(pilots.some(p => p.id === "guest-124"));
  assert.ok(pilots.some(p => p.id === "viaPassport"));
  assert.deepEqual(pilots.find(p => p.id === "published"), { id: "published", name: "Published", skills: ["Audio"], planet: "Europa", bio: "Makes sound for games." });
  assert.equal(pilots.find(p => p.id === "optedOut").planet, null);
  for (const id of ["draft", "hidden", "unmarked", "placeholder", "qa", "deleted", "anonymous", "disabled", "unverified"]) assert.ok(!pilots.some(p => p.id === id));
});
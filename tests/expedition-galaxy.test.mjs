import test from "node:test";
import assert from "node:assert/strict";
import { galaxyInitials, galaxyName, isGalaxyProfilePublic, publicGalaxyBio, searchGalaxy } from "../src/lib/expedition-galaxy.mjs";

test("Galaxy honors explicit public profiles and active published Passports", () => {
  assert.equal(isGalaxyProfilePublic({ profilePrivacy: "public" }), true);
  assert.equal(isGalaxyProfilePublic({}, { status: "active", visibility_public: true }), true);
  assert.equal(isGalaxyProfilePublic({}), false);
  assert.equal(isGalaxyProfilePublic(null, { status: "active", visibility_public: true }), false);
  assert.equal(isGalaxyProfilePublic({ profilePrivacy: "public" }, { status: "draft", visibility_public: true }), false);
  assert.equal(isGalaxyProfilePublic({ profilePrivacy: "public" }, { status: "active", visibility_public: false }), false);
  assert.equal(isGalaxyProfilePublic({ profilePrivacy: "private" }, { status: "active", visibility_public: true }), false);
});

test("Galaxy search can find later profiles and combine name, skill and beacon terms", () => {
  const profiles = Array.from({ length: 40 }, (_, i) => ({ name: "Pilot " + i, planet: null, skills: ["Unity"] }));
  profiles.push({ name: "Nova", planet: "Europa", skills: ["Sound design"] });
  assert.equal(searchGalaxy(profiles, " ").length, 41);
  assert.deepEqual(searchGalaxy(profiles, " NOVA sound europa "), [profiles.at(-1)]);
  assert.equal(searchGalaxy(profiles, "unmatched").length, 0);
});

test("directory keeps real handles and excludes only clear placeholders, test flags and inactive accounts", () => {
  const user = { profilePrivacy: "public", username: "Guest" };
  const auth = { emailVerified: true, providerData: [{ providerId: "password" }] };
  assert.equal(galaxyName(user, null, auth), null);
  assert.equal(galaxyName({ ...user, skills: ["Unity"] }, null, auth), "Guest");
  assert.equal(galaxyName({ ...user, username: "GAMERTAG" }, null, auth), "GAMERTAG");
  assert.equal(galaxyName({ ...user, username: "Kikerkov" }, null, auth), "Kikerkov");
  assert.equal(galaxyName({ ...user, username: "test1" }, null, auth), null);
  assert.equal(galaxyName({ ...user, username: " Test   2 " }, null, auth), null);
  assert.equal(galaxyName({ ...user, username: "Named", isTestAccount: true }, null, auth), null);
  assert.equal(galaxyName({ ...user, username: "Named" }, null, null), null);
  assert.equal(galaxyName({ ...user, username: "Named" }, null, { ...auth, disabled: true }), null);
  assert.equal(galaxyName({ ...user, username: "Named" }, null, { ...auth, emailVerified: false }), null);
  assert.equal(galaxyName({ ...user, username: "Named" }, null, { ...auth, emailVerified: false, providerData: [{ providerId: "google.com" }] }), "Named");
  assert.equal(publicGalaxyBio({ bio: "a".repeat(151) }), null);
  assert.equal(galaxyInitials("Иван Кикерков"), "ИК");
});
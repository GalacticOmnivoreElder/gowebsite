import test from "node:test";
import assert from "node:assert/strict";
import { isGalaxyProfilePublic, searchGalaxy } from "../src/lib/expedition-galaxy.mjs";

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

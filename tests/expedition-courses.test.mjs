import test from "node:test";
import assert from "node:assert/strict";
import { GO_INTENTS } from "../src/lib/go-intents.js";
import { expeditionCourses, expeditionGalaxyHref, getExpeditionCourse, resolveGalaxyMission } from "../src/lib/expedition-courses.mjs";

test("all product intents have a navigable Galaxy mission and do not grant access", () => {
  const covered = { mentorship: "mentorship", "become-mentor": "become-mentor", "publish-solo": "publish-solo", "find-team": "onboarding", "find-work": "find-work", "hire-talent": "hire-talent" };
  assert.deepEqual(Object.keys(covered).sort(), Object.keys(GO_INTENTS).sort());
  assert.equal(Object.keys(expeditionCourses).length, 9);
  const routes = new Set();
  for (const [id, course] of Object.entries(expeditionCourses)) {
    assert.equal(getExpeditionCourse(id), course);
    assert.equal(course.steps.length, 2);
    assert.match(course.href, /^\/(?!\/)/);
    const href = expeditionGalaxyHref(id);
    routes.add(href);
    assert.equal(resolveGalaxyMission(new URL(href, "https://example.test").searchParams.get("mission")), id);
  }
  assert.equal(routes.size, 9);
  assert.equal(expeditionCourses["hire-talent"].href, GO_INTENTS["hire-talent"].href);
  assert.equal(expeditionCourses["find-work"].href, GO_INTENTS["find-work"].href);
  assert.equal(expeditionCourses.onboarding.secondary.href, GO_INTENTS["find-team"].continueTo);
  assert.equal(resolveGalaxyMission(["crew", "hire-talent"]), null);
  assert.equal(getExpeditionCourse("__proto__"), null);
  assert.equal(expeditionGalaxyHref("https://example.test"), "/expedition/orbit");
});

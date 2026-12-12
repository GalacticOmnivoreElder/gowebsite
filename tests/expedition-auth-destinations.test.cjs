const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadSourceModule } = require("./helpers/load-source-module.cjs");
const { safeInternalRedirect, redirectWithPlan } = loadSourceModule(
  "src/lib/safe-redirect.js", ["safeInternalRedirect", "redirectWithPlan"]
);
const source = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const destination = (link) => new URL(link, "https://www.galacticomnivore.com").searchParams.get("redirect");

test("Matchmaking hands its destination to the sign-in flow", () => {
  const workspace = source("src/components/matchmaking/MatchmakingWorkspace.jsx");
  const link = workspace.match(/href="(\/login\?redirect=[^"]+)"[^>]*>Sign in to continue/);
  assert.ok(link);
  assert.equal(redirectWithPlan(destination(link[1]), null), "/matchmaking");
});

test("Creator Projects stays an allowed sign-in destination", () => {
  const workspace = source("src/components/projects/CreatorWorkspace.jsx");
  const link = workspace.match(/href="(\/login\?redirect=[^"]+)"[^>]*>Sign in to view your projects/);
  assert.ok(link);
  assert.equal(redirectWithPlan(destination(link[1]), null), "/creator-projects");
  assert.equal(safeInternalRedirect("/creator-projects?intent=publish-solo"), "/creator-projects?intent=publish-solo");
  assert.equal(safeInternalRedirect("/project/create?intent=hire-talent"), "/project/create?intent=hire-talent");
});

test("The added destinations remain restricted to the intended routes", () => {
  assert.equal(safeInternalRedirect("/matchmaking-elsewhere"), "/profile");
  assert.equal(safeInternalRedirect("https://example.test/creator-projects"), "/profile");
});

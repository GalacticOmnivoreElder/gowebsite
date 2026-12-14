const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("public impact cards preserve the four portfolio metrics and add only aggregate community metrics", () => {
  const {metrics}=require("../src/data/go-impact.json");
  assert.deepEqual(metrics.map((row)=>[row.id,row.value]), [
    ["projects",13],["completed-projects",7],["live-projects",5],["recruiting-projects",1],
    ["discord-members",394],["community-members",15],["approved-mentors",3],["active-businesses",2]
  ]);
  assert.equal(metrics.find((item)=>item.id==="discord-members").approximate,true);
  for (const metric of metrics) {
    assert.ok(metric.note.length>0&&metric.note.length<65);
    assert.ok(metric.source&&/^\d{4}-\d{2}-\d{2}$/.test(metric.asOf));
    assert.doesNotMatch(JSON.stringify(metric),/whop|price|@|paid/i);
  }
});
test("card layout renders no dates and both public routes use it", () => {
  const cards=fs.readFileSync("src/components/impact/ImpactMetrics.jsx","utf8");
  const preview=fs.readFileSync("src/components/landing/StatsPreview.js","utf8");
  const impact=fs.readFileSync("src/app/impact/page.js","utf8");
  assert.match(cards,/metric\.approximate/);
  assert.doesNotMatch(cards,/metric\.(period|asOf|source)/);
  assert.match(preview,/<ImpactMetrics \/>/);
  assert.match(impact,/<ImpactMetrics \/>/);
  assert.doesNotMatch(preview+impact,/Portfolio snapshot|Evidence reviewed|17 October 2026/);
});

test("public impact page keeps the stats and project link without the report download", () => {
  const impact=fs.readFileSync("src/app/impact/page.js","utf8");
  assert.match(impact,/href="#portfolio"/);
  assert.match(impact,/<ImpactMetrics \/>/);
  assert.doesNotMatch(impact,/Download the public report|go-impact-2026-10-17/);
});
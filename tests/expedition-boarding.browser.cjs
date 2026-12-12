const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");

const origin = process.env.GO_EXPEDITION_URL || "http://127.0.0.1:3238";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname)) {
  throw new Error("Run this test against the local guest preview, not production.");
}
const courseKey = "go.expedition.course";

async function open(browser, viewport, { signal = false, legacyCourse, motion = "no-preference" } = {}) {
  const page = await browser.newPage({ viewport, reducedMotion: motion });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/expedition/orbit") {
      return route.fulfill({ json: { accounts: 0, orbit: 0, origins: 0, pilots: [{ id: "nova-test", name: "Nova", skills: ["Sound design"], planet: "Europa", bio: "Makes sound for games." }, {id: "pixel-test", name: "Pixel", skills: ["Art"], planet: null}] } });
    }
    return route.continue();
  });
  await page.addInitScript(({ seedSignal, course, key }) => {
    if (sessionStorage.getItem("test.exp.init")) return;
    sessionStorage.setItem("test.exp.init", "yes");
    localStorage.setItem("go.receiver.id", "10000");
    if (seedSignal) localStorage.setItem("go.guestExpedition.signal", "yes");
    if (course) sessionStorage.setItem(key, course);
  }, { seedSignal: signal, course: legacyCourse, key: courseKey });
  await page.goto(origin + "/expedition", { timeout: 120000 });
  return { page, errors };
}

async function choose(page, label, destination = "airlock") {
  await page.getByRole("radio", { name: label }).check();
  await page.getByRole("button", { name: /Transmit reply/ }).click();
  const heading = page.getByRole("heading", { name: destination === "airlock" ? "Airlock open" : /Welcome aboard/ });
  await expect(heading).toBeFocused();
}

async function board(page) {
  const button = page.getByRole("button", { name: /Step aboard/ });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /Welcome aboard/ })).toBeFocused();
  await expect(page.getByRole("list", { name: "First flight progress" }).locator("[aria-current=step]")).toHaveText("On the bridge");
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const desktop = await open(browser, { width: 1440, height: 900 });
    const { page } = desktop;
    await expect(page.getByRole("heading", { name: /Someone is calling/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Set callsign" })).toBeEnabled();
    await page.getByRole("button", { name: "Mute tuning sound" }).click();
    const tuner = page.getByRole("slider");
    await tuner.press("Home");
    for (let i = 0; i < 19; i++) await tuner.press("ArrowRight");
    await page.getByRole("button", { name: /Capture carrier/ }).click();
    await tuner.press("Home");
    for (let i = 0; i < 11; i++) await tuner.press("ArrowRight");
    await page.getByRole("button", { name: /Receive transmission/ }).click();
    await choose(page, /learn how to make games/);
    await expect(page.getByRole("link", { name: /Start the Notice mission/ })).toHaveCount(0);
    await board(page);
    const notice = page.getByRole("link", { name: /Start the Notice mission/ });
    await expect(notice).toHaveAttribute("href", "/education/starter-pathway?from=expedition#world-notice");
    await expect(page.getByText(/Uncharted/)).toBeVisible();
    await notice.click();
    await expect(page.getByRole("heading", { name: /Step 1.*Notice/ })).toBeVisible();
    await page.locator("#starter-evidence").fill("I tried two choices in a familiar game.");
    await page.getByRole("button", { name: "Mark this step complete" }).click();
    await expect(page.getByRole("status")).toHaveText(/50 XP.*Marked on the bridge chart/);
    await page.getByRole("link", { name: /Return to the bridge/ }).click();
    await expect(page.getByText("Practiced · Signal Seeker")).toBeVisible();
    await expect(page.getByText(/Only in this tab/)).toBeVisible();
    await page.getByRole("link", { name: /Revisit Notice/ }).click();
    await page.getByRole("button", { name: "Confirm completion (no extra XP)" }).click();
    await expect(page.getByRole("status")).toHaveText(/0 XP awarded/);
    await page.getByRole("link", { name: /Return to the bridge/ }).click();
    await expect(page.getByText("Practiced · Signal Seeker")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: /Welcome aboard/ })).toBeVisible();
    await page.getByRole("button", { name: "Change course" }).click();
    await choose(page, /find people/, "bridge");
    await page.getByRole("link", { name: /Find a crew/ }).click();
    await expect(page.getByRole("heading", { name: "First mission: find your crew" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pixel" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search the Galaxy" }).fill("sound europa");
    const nova = page.getByRole("button", { name: "Nova" });
    await nova.focus();
    await page.keyboard.press("Enter");
    const preview = page.getByRole("dialog", { name: "Nova" });
    await expect(preview).toBeVisible();
    await expect(preview.getByText("Makes sound for games.")).toBeVisible();
    await expect(preview.getByText("Sound design")).toBeVisible();
    await expect(preview.getByRole("link", { name: "View full profile" })).toHaveAttribute("href", "/user/nova-test");
    await page.keyboard.press("Escape");
    await expect(preview).not.toBeVisible();
    await expect(nova).toBeFocused();
    await expect(page.getByRole("button", { name: "Pixel" })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Search the Galaxy" }).fill("unmatched");
    await expect(page.getByText("No public profiles match that search.")).toBeVisible();
    await page.getByRole("link", { name: "Back to Expedition" }).click();
    await page.getByRole("button", { name: "Reset experience" }).click();
    await expect(page.getByRole("heading", { name: /Someone is calling/ })).toBeVisible();
    assert.equal(await page.evaluate(key => sessionStorage.getItem(key), courseKey), null);
    assert.equal(await page.evaluate(() => sessionStorage.getItem("go.expedition.guestNotice")), null);
    assert.deepEqual(desktop.errors, []);
    console.log("PASS desktop: keyboard tuning, airlock, bridge, Notice completion lights the chart once, resume, reroute, reset");

    const { expeditionCourses, expeditionGalaxyHref } = await import("../src/lib/expedition-courses.mjs");
    await page.goto(origin + "/expedition/orbit");
    const chart = page.getByRole("navigation", { name: "Galaxy routes" });
    await expect(chart.getByRole("link")).toHaveCount(9);
    for (const [id, course] of Object.entries(expeditionCourses)) {
      await page.goto(origin + expeditionGalaxyHref(id));
      const mission = page.getByRole("region", { name: /First mission:/ });
      await expect(mission.getByRole("link", { name: course.action, exact: true })).toHaveAttribute("href", course.href);
      await expect(page.getByRole("searchbox", { name: "Search the Galaxy" })).toBeVisible();
    }
    console.log("PASS all nine Galaxy routes: correct missions, platform handoffs and public search");

    await page.close();
    const phone = await open(browser, { width: 390, height: 844 }, { signal: true, motion: "reduce" });
    await choose(phone.page, /here to explore/);
    await board(phone.page);
    assert.ok(await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await phone.page.getByRole("link", { name: /Explore the shared Galaxy/ }).click();
    await expect(phone.page.getByRole("heading", { name: "Shared Galaxy" })).toBeVisible();
    await phone.page.getByRole("button", { name: "Pixel" }).click();
    const mobilePreview = phone.page.getByRole("dialog", { name: "Pixel" });
    await expect(mobilePreview).toBeVisible();
    assert.ok(await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mobilePreview.getByRole("button", { name: "Close profile preview" }).click();
    await expect(mobilePreview).not.toBeVisible();
    await phone.page.goBack();
    await expect(phone.page.getByRole("heading", { name: /Welcome aboard/ })).toBeVisible();
    assert.deepEqual(phone.errors, []);
    await phone.page.close();
    console.log("PASS mobile: explore, shared orbit navigation, return, reduced motion, no overflow");

    const legacy = await open(browser, { width: 390, height: 844 }, { signal: true, legacyCourse: "passport" });
    await expect(legacy.page.getByRole("heading", { name: "Airlock open" })).toBeVisible();
    await board(legacy.page);
    await expect(legacy.page.getByRole("link", { name: /Open your GO Passport/ })).toHaveAttribute("href", "/profile/cv");
    assert.deepEqual(legacy.errors, []);
    await legacy.page.close();
    console.log("PASS existing course migration: Passport, no account writes");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });

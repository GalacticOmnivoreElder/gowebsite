const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const { loadSourceModule } = require("../helpers/load-source-module.cjs");

const mentorship = loadSourceModule("src/lib/mentorship.js", ["MENTORSHIP_CONSENT_VERSION", "MENTOR_CONDUCT_VERSION", "MENTOR_TERMS_VERSION", "MENTOR_REVIEW_DECISIONS", "normalizeMentorReviewDecision", "authorizeMentorshipAction", "cleanMentorApplicationProfile", "cleanMentorshipRequest", "serializeMentorProfile", "serializeMentorApplicationSummary", "serializeMentorshipApplication", "serializeMentorshipRequest"], { stripImports: true, sandbox: { hasCommunityContentAccess: (data, options = {}) => options.admin === true || data.activeMember === true, hasMentorToolAccess: (data) => data.mentorStatus === "approved" && data.legacyMentorAccess === true } });

test("canonical access gates do not use allowlists", () => {
  const config = { featureFlags: { mentorshipSystem: true, publicMentorBrowsing: false, mentorshipRequests: true, mentorApplications: true } };
  assert.equal(mentorship.authorizeMentorshipAction({ uid: "member", userData: { activeMember: true } }, "browse_mentors", config).reason, "public_browsing_disabled");
  assert.equal(mentorship.authorizeMentorshipAction({ uid: "member", userData: { activeMember: true } }, "create_request", config).allowed, true);
  assert.equal(mentorship.authorizeMentorshipAction({ uid: "applicant", userData: {} }, "apply_mentor", config).allowed, true);
  assert.equal(mentorship.authorizeMentorshipAction({ uid: "legacy", userData: { mentorStatus: "approved", legacyMentorAccess: true } }, "manage_active_mentorship", config).allowed, true);
});

test("mentor submissions require current terms and public profile consent", () => {
  const base = { displayName: "Alex", professionalHeadline: "Designer", biography: "Practical design mentor", areasOfExpertise: ["Systems"], supportedDisciplines: ["Design"], toolsAndTechnologies: ["Unity"], languages: ["English"], availableFormats: ["online"], generalAvailability: "Weekday evenings", preferredMenteeLevels: ["beginner"], conflictOfInterestDeclaration: "None", publicProfileConsent: true, conductVersion: mentorship.MENTOR_CONDUCT_VERSION, termsVersion: mentorship.MENTOR_TERMS_VERSION };
  assert.equal(mentorship.cleanMentorApplicationProfile(base, { submitting: true }).publicProfileConsent, true);
  assert.throws(() => mentorship.cleanMentorApplicationProfile({ ...base, termsVersion: "outdated" }, { submitting: true }), /terms/);
});

test("mentor portfolio links retain custom text and validate URLs", () => {
  const profile = mentorship.cleanMentorApplicationProfile({ evidenceLinks: [{ label: "My artwork", url: "https://example.com/art" }] });
  assert.equal(profile.evidenceLinks[0].label, "My artwork");
  assert.equal(profile.evidenceLinks[0].url, "https://example.com/art");
  assert.throws(() => mentorship.cleanMentorApplicationProfile({ evidenceLinks: [{ label: "Bad", url: "javascript:alert(1)" }] }), /HTTPS/);
});

test("mentor review decisions never reuse the submitted application status", () => {
  assert.equal(mentorship.normalizeMentorReviewDecision(" approved "), "approved");
  assert.equal(mentorship.normalizeMentorReviewDecision("submitted"), null);
  assert.deepEqual(Array.from(mentorship.MENTOR_REVIEW_DECISIONS), ["approved", "needs_information", "rejected", "paused", "suspended", "archived"]);
});

test("participant serializers exclude staff-only fields", () => {
  assert.doesNotMatch(JSON.stringify(mentorship.serializeMentorshipRequest("request-1", { internalReviewNotes: "restricted" })), /restricted/);
  assert.doesNotMatch(JSON.stringify(mentorship.serializeMentorProfile("mentor-1", { internalReviewNotes: "restricted" })), /restricted/);
  assert.doesNotMatch(JSON.stringify(mentorship.serializeMentorshipApplication("application-1", { internalNotes: "restricted" })), /restricted/);
});

test("admin mentor summaries expose scheduling invitation history", () => {
  const summary = mentorship.serializeMentorApplicationSummary(
    "mentor-1",
    { status: "approved", schedulingInviteSentAt: "2026-11-03T10:00:00.000Z", schedulingInviteCount: 2 },
    {}
  );
  assert.equal(summary.schedulingInviteSentAt, "2026-11-03T10:00:00.000Z");
  assert.equal(summary.schedulingInviteCount, 2);
});

test("admin mentorship request serializer exposes the full private submission", () => {
  const request = mentorship.serializeMentorshipRequest("request-1", {
    menteeDisplayName: "Test member",
    submittedAt: "2026-11-04T10:00:00.000Z",
    internalReviewNotes: "Staff-only note",
    expectationsAcknowledged: true,
    dataSharingConsent: true,
  }, { includeInternal: true });
  assert.equal(request.menteeDisplayName, "Test member");
  assert.equal(request.submittedAt, "2026-11-04T10:00:00.000Z");
  assert.equal(request.expectationsAcknowledged, true);
  assert.equal(request.dataSharingConsent, true);
  assert.equal(request.internalReviewNotes, "Staff-only note");
});

test("one canonical backend and public route are wired", () => {
  const service = fs.readFileSync("src/lib/mentorship-service.js", "utf8");
  const admin = fs.readFileSync("src/components/admin/MentorshipAdminWorkspace.jsx", "utf8");
  const page = fs.readFileSync("src/app/mentorship/page.js", "utf8");
  const requestRoute = fs.readFileSync("src/app/api/mentorship/requests/route.js", "utf8");
  const adminRoute = fs.readFileSync("src/app/api/admin/mentorships/route.js", "utf8");
  for (const collection of ["mentorship_requests", "mentorship_suggestions", "mentorship_applications", "mentorship_engagements", "mentorship_checkins", "mentorship_reports", "mentorship_audit_events"]) assert.match(service, new RegExp(collection));
  assert.match(page, /MentorDirectory/);
  assert.match(admin, /Approve & publish/);
  assert.match(admin, /Open full application/);
  assert.match(admin, /Open full request/);
  assert.match(admin, /Full mentorship request/);
  assert.match(admin, /send_mentor_scheduling_email/);
  assert.match(admin, /Publish to directory/);
  assert.match(service, /mentorPublicProfileEnabled: publicProfileReady/);
  assert.match(service, /mentor_application\.scheduling_invite_sent/);
  assert.match(service, /publishMentorProfile/);
  assert.match(service, /mentor_membership_required/);
  assert.match(adminRoute, /sendMentorSchedulingInvite/);
  assert.match(adminRoute, /publishMentorProfile/);
  assert.match(requestRoute, /create_request/);
});

import { Suspense } from "react";
import { adminDb } from "@/lib/firebase-admin";
import { getEffectiveMembership } from "@/lib/auth-utils";
import Link from "next/link";
import { PricingDisplay } from "@/components/pricing/PricingDisplay";
import { Button } from "@/components/ui/button";
import { createMetadata } from "@/lib/seo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getMentorApplicationState } from "@/lib/product-settings";
import { getProductConfig } from "@/lib/product-config";
import { MentorApplicationButton } from "@/components/pricing/MentorApplicationButton";
import { GO_INTENTS, validGoIntent } from "@/lib/go-intents";

export const dynamic = "force-dynamic";

export const metadata = createMetadata({
  title: "GO Membership",
  description:
    "Review GO Community, GO Mentor, and GO Business membership access, pricing, billing, and programme routes.",
  path: "/membership",
});

const intentContext = {
  mentorship: {
    eyebrow: "Learn / mentorship",
    title: "Get ongoing guidance for a real milestone",
    body: "Mentorship is a separate GO application programme and is not included in a paid subscription. Public learning questions remain available to everyone on Learn; approved programme routes are reviewed separately.",
  },
  "become-mentor": {
    eyebrow: "Learn / mentor",
    title: "Share your experience with GO",
    body: "Mentor applications, interviews, and approval are handled separately from GO subscriptions. Applying does not create a paid membership or guarantee publication.",
  },
  "publish-solo": {
    eyebrow: "Portfolio / solo creator",
    title: "Build and publish your game with GO",
    body: "Community members can own one unreleased creator project at a time and use the project workspace subject to GO review and project terms.",
  },
  "find-team": {
    eyebrow: "Portfolio / collaboration",
    title: "Find collaborators and build visible work",
    body: "Membership gives you access to eligible project roles and one included creator project. Continue to project opportunities after reviewing the access that fits your goal.",
  },
  "find-work": {
    eyebrow: "Outsource / contributor",
    title: "Find paid project work",
    body: "Return to the Projects board to browse paid briefs first. Each project keeps its own application rules, including the existing free-account exceptions.",
  },
  "hire-talent": {
    eyebrow: "Outsource / business",
    title: "Hire talent with GO Business",
    body: "Business members can create unlimited projects, review applicants, and manage teams. Projects are subject to GO review.",
  },
};

async function MembershipPlans({ checkoutEnabled, mentorCheckoutEnabled }) {
  const counts = { free: 0, member: 0, mentor: 0, company: 0 };
  try {
    const snapshot = await adminDb.collection("users")
      .select("activeMember", "membershipTier", "subscriptionStatus", "subscriptionEndsAt", "subscriptionId", "whopMembership", "manualMembership")
      .get();
    const now = new Date();
    for (const user of snapshot.docs) {
      const membership = getEffectiveMembership(user.data(), { now });
      const tier = membership.activeMember ? membership.membershipTier : "free";
      if (!Object.hasOwn(counts, tier)) {
        throw new Error("An active membership has an unrecognized tier");
      }
      counts[tier] += 1;
    }
  } catch (error) {
    console.error("Could not load membership counts", error);
    return <PricingDisplay checkoutEnabled={checkoutEnabled} mentorCheckoutEnabled={mentorCheckoutEnabled} />;
  }

  return <PricingDisplay checkoutEnabled={checkoutEnabled} mentorCheckoutEnabled={mentorCheckoutEnabled} counts={counts} />;
}

export default async function MembershipPage({ searchParams }) {
  const params = await searchParams;
  const creatorMembershipRequired = params?.reason === "creator";
  const selectedIntent = validGoIntent(params?.intent);
  const selectedPath = selectedIntent ? intentContext[selectedIntent] : null;
  const { membershipCheckoutEnabled, mentorCheckoutEnabled } = getProductConfig();
  const mentorApplicationState = await getMentorApplicationState();

  return (
    <div className="min-w-0 overflow-x-hidden bg-background text-foreground">
      <main>
        <section className="border-b">
          <div className="container mx-auto max-w-7xl px-4 py-10 md:py-14">
            <p className="mb-3 text-sm font-semibold uppercase text-primary">
              Galactic Omnivore Membership
            </p>
            <h1 className="max-w-3xl break-words text-4xl font-bold md:text-5xl">
              Find your place in the GO community
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
              Choose the membership that fits your creative goals. Start with a free account or unlock more with a paid plan.
            </p>
          </div>
        </section>

        {selectedPath && (
          <section className="border-b border-primary/25 bg-primary/[0.04]" aria-labelledby="membership-intent-heading">
            <div className="container mx-auto max-w-5xl px-4 py-7 md:py-9">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary">{selectedPath.eyebrow}</p>
              <h2 id="membership-intent-heading" className="mt-2 text-2xl font-bold md:text-3xl">{selectedPath.title}</h2>
              <p className="mt-2 max-w-3xl text-muted-foreground">{selectedPath.body}</p>
              <p className="mt-3 text-sm text-muted-foreground">Selected path: <strong className="text-foreground">{GO_INTENTS[selectedIntent].label}</strong></p>
            </div>
          </section>
        )}

        <section id="plans" className="container mx-auto max-w-7xl px-4 py-8 md:py-12">
          {creatorMembershipRequired && (
            <Alert className="mb-8">
              <AlertTitle>Choose your project access</AlertTitle>
              <AlertDescription>Community includes one unreleased creator project. GO Business accounts can create unlimited projects, subject to GO review.</AlertDescription>
            </Alert>
          )}
          <div id="paid-plans" className="scroll-mt-24">
            <Suspense fallback={<PricingDisplay checkoutEnabled={membershipCheckoutEnabled} mentorCheckoutEnabled={mentorCheckoutEnabled} />}><MembershipPlans checkoutEnabled={membershipCheckoutEnabled} mentorCheckoutEnabled={mentorCheckoutEnabled} /></Suspense>
          </div>
          <div className="mt-10">
            <div className="rounded-xl border bg-card/50 p-6">
              <h2 className="text-xl font-semibold">Apply to become a mentor</h2>
              <p className="mt-2 text-sm text-muted-foreground">Mentor participation requires a separate application, interview and GO approval.</p>
              <div className="mt-5"><MentorApplicationButton applicationsOpen={mentorApplicationState.open} /></div>
            </div>
          </div>
          <p className="mt-6 text-sm text-muted-foreground">Membership covers the digital and community access described above. Mentorship, consulting, custom production and mentor earning arrangements are separate GO programmes or services.</p>
        </section>

        <section className="border-t">
          <div className="container mx-auto flex max-w-5xl flex-col gap-5 px-4 py-12 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold">Questions before joining?</h2>
              <p className="mt-1 text-muted-foreground">
                Contact support if you need help understanding access or
                billing before you choose.
              </p>
            </div>
            <Button variant="outline" asChild>
              <Link href="/contact">Contact support</Link>
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}

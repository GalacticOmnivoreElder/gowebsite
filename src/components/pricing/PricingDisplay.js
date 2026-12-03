"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { ArrowRight, Building2, Check, User, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import SubscribeButton from "@/components/ui/SubscribeButton";
import { MentorApplicationButton } from "@/components/pricing/MentorApplicationButton";
import MobxStore from "@/mobx";
import { auth } from "@/firebase";
import { parseCheckoutPlanKey } from "@/lib/checkout-navigation";
import { canChooseMembershipPlan } from "@/lib/membership-ui";
import { beginSubscriptionConfirmationAttempt } from "@/lib/subscription-confirmation";
import { trackEvent } from "@/lib/analytics/client";
import {
  BILLING_INTERVALS,
  MEMBERSHIP_PLANS,
} from "@/constants/membership";

const planIcons = {
  community: User,
  mentor: Users,
  business: Building2,
};

const formatPrice = (amount) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(amount);

function MembershipCount({ count, label }) {
  const countRef = useRef(null);

  useEffect(() => {
    const element = countRef.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const animate = (now) => {
        const progress = Math.min((now - start) / 900, 1);
        const value = Math.round(count * (1 - (1 - progress) ** 3));
        element.textContent = value.toLocaleString("en-US");
        if (progress < 1) frame = requestAnimationFrame(animate);
      };
      element.textContent = "0";
      frame = requestAnimationFrame(animate);
    }, { threshold: 0.25 });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [count]);

  return (
    <span
      ref={countRef}
      aria-label={`${count.toLocaleString("en-US")} ${label}`}
      className="absolute right-6 top-6 text-xl font-bold tabular-nums text-primary"
    >
      {count.toLocaleString("en-US")}
    </span>
  );
}

const formatPendingDate = (value) => {
  if (!value) return null;
  const date =
    typeof value?.toDate === "function"
      ? value.toDate()
      : value?._seconds || value?.seconds
      ? new Date((value._seconds || value.seconds) * 1000)
      : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(date);
};

export const PricingDisplay = observer(({ checkoutEnabled = false, mentorCheckoutEnabled = false, applicationsOpen = false, counts = null }) => {
  const [interval, setInterval] = useState("monthly");
  const resumedCheckout = useRef(false);
  const user = MobxStore.user;
  const authLoading = MobxStore.loading || MobxStore.permissionsLoading;
  const isAnonymous = MobxStore.isUserAnonymous;
  const hasActiveSubscription = MobxStore.hasActiveSubscription;
  const legacyCheckout = user?.billingProvider === "polar";
  const currentTier =
    MobxStore.permissions?.permissions?.membershipTier ||
    user?.membershipTier ||
    null;
  const hasActiveBusinessMembership =
    hasActiveSubscription && currentTier === "company";
  const pendingBusinessUpgrade =
    (user?.pendingMembershipTier === "company" &&
    user?.pendingMembershipStatus === "scheduled"
      ? {
          pendingMembershipCurrency: user.pendingMembershipCurrency,
          pendingMembershipEffectiveAt: user.pendingMembershipEffectiveAt,
          pendingMembershipInterval: user.pendingMembershipInterval,
          pendingMembershipPriceAmount: user.pendingMembershipPriceAmount,
          pendingMembershipTier: user.pendingMembershipTier,
        }
      : null);

  useEffect(() => {
    trackEvent("membership_viewed", {
      page_path:
        typeof window !== "undefined" ? window.location.pathname : "/membership",
    });
  }, []);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && auth.currentUser) {
        MobxStore.checkPermissions(true);
      }
    };
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const selection = parseCheckoutPlanKey(searchParams.get("plan"));
    if (!selection) return;
    setInterval(selection.interval);
    if (!checkoutEnabled || (selection.tier === "mentor" && !mentorCheckoutEnabled)) return;
    if (
      resumedCheckout.current ||
      authLoading ||
      !user ||
      isAnonymous
    ) {
      return;
    }

    resumedCheckout.current = true;
    searchParams.delete("plan");
    const remainingQuery = searchParams.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ""}${window.location.hash}`
    );

    const canChoosePlan = canChooseMembershipPlan({
      hasActiveSubscription,
      currentTier:
        MobxStore.permissions?.permissions?.membershipTier ||
        user?.membershipTier,
      pendingTier: user?.pendingMembershipTier,
      targetTier: selection.tier,
      subscriptionStatus: user?.subscriptionStatus,
      willRenew: user?.willRenew,
    });

    if (!canChoosePlan) {
      return;
    }

    const resumeCheckout = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      const token = await currentUser.getIdToken();
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          interval: selection.interval,
          tier: selection.tier,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.url) {
        throw new Error(result.error || "Failed to start checkout.");
      }

      if (result.flow !== "portal") {
        beginSubscriptionConfirmationAttempt({
          baselineConfirmationId: user?.membershipConfirmationId || null,
          baselineMembershipTier: currentTier,
          interval: selection.interval,
          mode: "purchase",
          tier: selection.tier,
          userId: user.uid,
        });
      }
      window.location.assign(result.url);
    };

    resumeCheckout().catch((error) => {
      console.error("Could not resume membership checkout:", error);
      window.alert(error.message);
    });
  }, [authLoading, checkoutEnabled, mentorCheckoutEnabled, currentTier, hasActiveSubscription, isAnonymous, user]);

  const displayedPlans = MEMBERSHIP_PLANS;

  return (
    <div className="min-w-0 max-w-full space-y-8">
      <div className="flex justify-center">
        <div
          className="inline-flex w-full max-w-xs rounded-md border bg-muted/30 p-1"
          role="group"
          aria-label="Billing interval"
        >
          {BILLING_INTERVALS.map((option) => (
            <Button
              key={option.id}
              type="button"
              size="sm"
              variant={interval === option.id ? "default" : "ghost"}
              className={`min-w-0 ${
                option.id === "annual" ? "flex-[1.65] gap-2" : "flex-1"
              }`}
              aria-pressed={interval === option.id}
              onClick={() => {
                setInterval(option.id);
                trackEvent("membership_tier_selected", {
                  membership_tier: currentTier || "community",
                  billing_interval: option.id,
                });
              }}
            >
              {option.label}
              {option.id === "annual" && (
                <span
                  className={`shrink-0 rounded-sm px-2 py-0.5 text-xs font-semibold leading-none ${
                    interval === "annual"
                      ? "bg-primary-foreground/15 text-primary-foreground"
                      : "bg-primary/15 text-primary"
                  }`}
                >
                  Save up to 20%
                </span>
              )}
            </Button>
          ))}
        </div>
      </div>

      {hasActiveBusinessMembership && (
        <div className="mx-auto flex max-w-5xl flex-col gap-4 rounded-lg border border-primary/35 bg-primary/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-foreground">
              GO Business is active
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              You have every Community benefit plus project creation and
              team-management tools.
            </p>
          </div>
          <Button variant="outline" asChild className="shrink-0">
            <Link href="/billing">Manage Business membership</Link>
          </Button>
        </div>
      )}

      {pendingBusinessUpgrade && !hasActiveBusinessMembership && (
        <div className="mx-auto flex max-w-5xl flex-col gap-4 rounded-lg border border-primary/35 bg-primary/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-foreground">
              GO Business upgrade scheduled
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              GO Community stays active until{" "}
              {formatPendingDate(
                pendingBusinessUpgrade.pendingMembershipEffectiveAt
              ) || "your next renewal date"}
              . Business access begins only after Polar applies the change.
            </p>
          </div>
          <Button variant="outline" asChild className="shrink-0">
            <Link href="/billing">Manage scheduled upgrade</Link>
          </Button>
        </div>
      )}

      <div
        className="mx-auto grid min-w-0 max-w-7xl grid-cols-1 gap-6 md:grid-cols-2"
        aria-label="Membership plans"
      >
        <Card id="public-free" className="relative flex min-w-0 flex-col">
          {counts && <MembershipCount count={counts.free} label="free accounts" />}
          <CardHeader className="space-y-5 px-4 pb-4 sm:px-6">
            <div className="flex min-h-8 items-center gap-3">
              <User className="h-6 w-6 text-primary" />
              <span className="text-sm font-medium text-muted-foreground">For everyone</span>
            </div>
            <div>
              <CardTitle className="text-2xl">Free</CardTitle>
              <p className="mt-2 text-sm text-muted-foreground sm:min-h-12">Create a GameDev Passport and explore public projects, learning resources and community routes.</p>
            </div>
            <div className="min-h-24">
              <span className="text-4xl font-bold">0</span>
              <span className="ml-2 text-muted-foreground">MKD</span>
            </div>
          </CardHeader>
          <CardFooter className="px-4 pb-5 pt-0 sm:px-6">
            <Button asChild variant="outline" size="lg" className="w-full"><Link href="/signup">Create a free account</Link></Button>
          </CardFooter>
          <CardContent className="px-4 pt-2 sm:px-6">
            <ul className="space-y-3">
              {["Create a GameDev Passport profile", "Browse public projects and resources", "Explore public learning and community routes"].map((benefit) => (
                <li key={benefit} className="flex items-start gap-3 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{benefit}</span></li>
              ))}
            </ul>
          </CardContent>
        </Card>
        {displayedPlans.map((plan) => {
          const Icon = planIcons[plan.id];
          const price = plan.pricing[interval];
          const isCurrentPlan =
            hasActiveSubscription && currentTier === plan.tier;
          const isUpgradeTarget =
            hasActiveSubscription &&
            currentTier === "member" &&
            plan.tier === "company";
          const isIncludedWithBusiness =
            hasActiveBusinessMembership && plan.tier === "member";
          const isHighlighted =
            isCurrentPlan ||
            (!hasActiveBusinessMembership &&
              (plan.popular || isUpgradeTarget));

          return (
            <Card
              key={plan.id}
              id={`${plan.id}-plan`}
              className={`scroll-mt-24 relative min-w-0 max-w-full flex h-full flex-col overflow-hidden ${
                isHighlighted ? "border-primary" : ""
              }`}
            >
              {counts && <MembershipCount count={counts[plan.tier]} label={`active ${plan.name} members`} />}
              <CardHeader className="min-w-0 space-y-5 px-4 pb-4 sm:px-6">
                <div className="flex min-h-8 flex-wrap items-center justify-between gap-3 pr-16">
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon className="h-6 w-6 text-primary" />
                    <span className="min-w-0 text-sm font-medium text-muted-foreground">
                      {plan.audience}
                    </span>
                  </div>
                  {isCurrentPlan ? (
                    <Badge className="shrink-0">Current membership</Badge>
                  ) : pendingBusinessUpgrade && plan.tier === "company" ? (
                    <Badge className="shrink-0">Upgrade scheduled</Badge>
                  ) : isIncludedWithBusiness ? (
                    <Badge variant="outline" className="shrink-0">
                      Included with GO Business
                    </Badge>
                  ) : (
                    plan.popular && (
                      <Badge className="shrink-0">Popular</Badge>
                    )
                  )}
                </div>

                <div>
                  <CardTitle className="text-2xl">{plan.name}</CardTitle>
                  <p className="mt-2 text-sm text-muted-foreground sm:min-h-12">
                    {plan.description}
                  </p>
                </div>

                <div className="min-h-24">
                  <div className="flex items-end gap-2">
                    <span className="text-4xl font-bold">
                      {formatPrice(price.amount)}
                    </span>
                    <span className="pb-1 text-muted-foreground">
                      MKD / {price.period}
                    </span>
                  </div>
                  <div className="mt-2 flex min-h-6 flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span>{price.billingNote}</span>
                    {price.savings && (
                      <Badge variant="outline">{price.savings}</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Tax may be added at checkout. Whop may show a converted local-currency price. Renews {interval === "annual" ? "annually" : "monthly"} until canceled.
                  </p>
                </div>
              </CardHeader>

              <CardFooter className="min-w-0 flex-col items-stretch gap-3 px-4 pb-5 pt-0 sm:px-6">
                {legacyCheckout && checkoutEnabled && (plan.tier !== "mentor" || mentorCheckoutEnabled) ? (
                  <SubscribeButton tier={plan.tier} interval={interval} useServerCheckout legacyCheckout className="w-full" size="lg">
                    Join {plan.name} with Whop <ArrowRight className="ml-2 h-4 w-4" />
                  </SubscribeButton>
                ) : pendingBusinessUpgrade && plan.tier === "company" ? (
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full"
                    asChild
                  >
                    <Link href="/billing">Manage scheduled upgrade</Link>
                  </Button>
                ) : isCurrentPlan && hasActiveBusinessMembership ? (
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full"
                    asChild
                  >
                    <Link href="/billing">Manage current membership</Link>
                  </Button>
                ) : isIncludedWithBusiness ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="w-full"
                    disabled
                  >
                    <Check className="mr-2 h-4 w-4" />
                    Included with GO Business
                  </Button>
                ) : isCurrentPlan ? (
                  <Button variant="outline" size="lg" className="w-full" asChild>
                    <Link href="/billing">Manage membership</Link>
                  </Button>
                ) : hasActiveSubscription ? (
                  <Button variant="outline" size="lg" className="w-full" asChild>
                    <Link href="/faq#changing-membership">How to change membership</Link>
                  </Button>
                ) : !checkoutEnabled || (plan.tier === "mentor" && !mentorCheckoutEnabled) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="w-full"
                    disabled
                  >
                    Coming soon
                  </Button>
                ) : (
                  <SubscribeButton
                    tier={plan.tier}
                    interval={interval}
                    useServerCheckout
                    className="w-full"
                    variant={
                      plan.popular || isUpgradeTarget
                        ? "default"
                        : "outline"
                    }
                    size="lg"
                  >
                    Join {plan.name}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </SubscribeButton>
                )}
              </CardFooter>

              <CardContent className="min-w-0 flex-1 px-4 pt-2 sm:px-6">
                <ul className="space-y-3">
                  {plan.benefits.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-3 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span className="min-w-0 break-words">{benefit}</span>
                    </li>
                  ))}
                </ul>
                {plan.verificationNotice && (
                  <div className="mt-5 rounded-md border border-primary/30 bg-primary/5 p-4">
                    <p className="text-sm font-semibold">Interview and verification required</p>
                    <p className="mt-2 text-sm text-muted-foreground">{plan.verificationNotice}</p>
                    {applicationsOpen && <div className="mt-4"><MentorApplicationButton applicationsOpen={applicationsOpen} /></div>}
                  </div>
                )}
              </CardContent>


            </Card>
          );
        })}
      </div>

      <p className="text-center text-sm text-muted-foreground">
        Prices are shown in MKD. Choose one membership for your needs. {checkoutEnabled
          ? "Existing members can manage their subscription in Billing."
          : "New membership checkout is temporarily unavailable; existing members can manage their subscription in Billing."}
        {" "}<Link className="text-primary underline underline-offset-4" href="/faq#changing-membership">How to change plans or billing interval</Link>.
      </p>
    </div>
  );
});

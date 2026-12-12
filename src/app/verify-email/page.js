"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import MobxStore from "@/mobx";
import { auth } from "@/firebase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { safeInternalRedirect } from "@/lib/safe-redirect";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const redirect = safeInternalRedirect(searchParams.get("redirect"));
  const deliveryUnavailable = searchParams.get("delivery") === "unavailable";
  const [state, setState] = useState("idle");
  const [message, setMessage] = useState(
    deliveryUnavailable
      ? "Your account was created, but the verification email could not be delivered yet. Try sending it again below."
      : ""
  );
  const cooldownTimer = useRef(null);
  const [checking, setChecking] = useState(false);

  useEffect(
    () => () => {
      if (cooldownTimer.current) window.clearTimeout(cooldownTimer.current);
    },
    []
  );

  const confirm = async () => {
    if (checking) return;
    setChecking(true);
    setMessage("");
    try {
      await auth.authStateReady();
      const account = auth.currentUser;
      if (!account || account.isAnonymous) {
        router.replace("/login?redirect=" + encodeURIComponent(redirect));
        return;
      }
      await account.reload();
      if (account.emailVerified !== true) {
        setMessage("Your email isn't verified yet. Open the link in your inbox, then try again.");
        return;
      }
      await account.getIdToken(true);
      router.replace(redirect);
    } catch {
      setMessage("Could not check verification. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  const resend = async () => {
    if (state === "sending" || state === "cooldown") return;
    setState("sending");
    setMessage("");
    try {
      await auth.authStateReady();
      if (!auth.currentUser || auth.currentUser.isAnonymous) {
        setMessage("Sign in to resend the verification email.");
        setState("idle");
        return;
      }
      const result = await MobxStore.sendVerificationEmail({ redirect });
      setMessage(
        result.skipped
          ? "This account is already verified."
          : "A new verification email has been sent."
      );
      setState("cooldown");
      cooldownTimer.current = window.setTimeout(
        () => setState("idle"),
        60_000
      );
    } catch (error) {
      setMessage(
        error?.message ||
          "A verification email could not be sent yet. Please wait and try again."
      );
      setState("idle");
    }
  };

  return (
    <Card className="w-full max-w-lg">
      <CardHeader className="text-center">
        <MailCheck className="h-12 w-12 text-primary mx-auto" />
        <CardTitle className="mt-3">Verify your email address</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 text-center">
        <p className="text-muted-foreground">
          {deliveryUnavailable
            ? "Use the resend button to request a fresh verification link."
            : "We sent a verification link to your account email. Open it to confirm your address, then continue to Galactic Omnivore."}
        </p>
        {message && <p className="text-sm" role="status">{message}</p>}
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={resend}
            disabled={state !== "idle"}
          >
            {state === "sending"
              ? "Sending…"
              : state === "cooldown"
                ? "Email sent"
                : "Resend verification"}
          </Button>
          <Button type="button" onClick={confirm} disabled={checking}>
            {checking ? "Checking…" : "I verified my email"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="container mx-auto min-h-[60vh] flex items-center justify-center py-12">
      <Suspense fallback={<p>Loading…</p>}>
        <VerifyEmailContent />
      </Suspense>
    </div>
  );
}

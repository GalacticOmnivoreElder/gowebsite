"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { auth } from "@/firebase";

const labels = [
  ["primaryRole", "Primary role"], ["skills", "Skills"], ["currentGoal", "Current goal"],
  ["availability", "Availability"], ["timeCommitment", "Preferred time commitment"],
  ["lookingFor", "Looking for"], ["canHelpWith", "Can help with"], ["needsHelpWith", "Needs help with"], ["blocker", "Current blocker"],
];

function Answers({ userId }) {
  const [state, setState] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const user = auth.currentUser;
        if (!user) throw new Error("Sign in again with your admin account.");
        const token = await user.getIdToken();
        if (controller.signal.aborted) return;
        const response = await fetch("/api/admin/users/" + encodeURIComponent(userId) + "/onboarding", {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Couldn't load the onboarding answers.");
        if (!controller.signal.aborted) setState({ payload });
      } catch (error) {
        if (!controller.signal.aborted) setState({ error: error.message });
      }
    };
    load();
    return () => controller.abort();
  }, [userId, attempt]);

  if (state.loading) return <p role="status">Loading answers…</p>;
  if (state.error) return (
    <div className="space-y-2">
      <p role="alert">{state.error}</p>
      <Button variant="outline" onClick={() => { setState({ loading: true }); setAttempt((n) => n + 1); }}>Try again</Button>
    </div>
  );
  if (state.payload?.status !== "available") return <p>No completed onboarding answers are available to share.</p>;
  const answers = state.payload.onboarding;
  return <dl className="space-y-3">
    {labels.map(([key, label]) => {
      const value = Array.isArray(answers[key]) ? answers[key].join(", ") : answers[key];
      return value ? <div key={key}><dt className="font-medium">{label}</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{value}</dd></div> : null;
    })}
  </dl>;
}

export default function AdminOnboardingAnswers({ user }) {
  const [open, setOpen] = useState(false);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline" size="sm">Onboarding answers</Button></DialogTrigger>
    <DialogContent className="max-h-[85vh] w-[calc(100%-2rem)] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Onboarding answers for {user.name}</DialogTitle>
        <DialogDescription>Completed answers shared with GO admins. Read-only.</DialogDescription>
      </DialogHeader>
      {open ? <Answers key={user.id} userId={user.id} /> : null}
    </DialogContent>
  </Dialog>;
}

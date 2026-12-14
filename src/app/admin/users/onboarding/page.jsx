"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AdminOnboardingAnswers from "@/components/admin/AdminOnboardingAnswers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { auth } from "@/firebase";
import { loadAdminUsers } from "@/lib/admin-users.mjs";

export default function AdminOnboardingPage() {
  const [state, setState] = useState({ loading: true });
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loadAdminUsers(auth).then((users) => {
      if (active) setState({ users });
    }).catch((error) => {
      if (active) setState({ error: error.message || "Couldn't load users." });
    });
    return () => { active = false; };
  }, [attempt]);

  const needle = query.trim();
  const folded = needle.toLowerCase();
  const matches = needle ? (state.users || []).filter((user) =>
    user.id === needle || [user.name, user.email].some((value) =>
      typeof value === "string" && value.toLowerCase().includes(folded))) : [];

  return <section className="max-w-4xl space-y-6">
    <div className="space-y-2">
      <h1 className="text-3xl font-bold">Onboarding answers</h1>
      <p className="text-muted-foreground">Review completed answers that a member agreed to share with GO admins.</p>
    </div>
    <nav aria-label="User management" className="flex flex-wrap gap-2 border-b pb-3">
      <Button asChild variant="ghost"><Link href="/admin/users">Users</Link></Button>
      <Button asChild variant="secondary"><Link href="/admin/users/onboarding" aria-current="page">Onboarding answers</Link></Button>
    </nav>
    {state.loading ? <p role="status">Loading users…</p> : state.error ? <div className="space-y-2">
      <p role="alert">{state.error}</p>
      <Button variant="outline" onClick={() => { setState({ loading: true }); setAttempt((n) => n + 1); }}>Try again</Button>
    </div> : <>
      <div className="space-y-2">
        <label htmlFor="onboarding-user-search" className="text-sm font-medium">Find a user</label>
        <Input id="onboarding-user-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, or exact Firebase user ID" autoComplete="off" />
      </div>
      {!needle ? <p className="text-sm text-muted-foreground">Search to open one member’s answers at a time.</p> : matches.length === 0 ? <p role="status">No matching users.</p> : <>
        <p className="text-sm text-muted-foreground" role="status">{matches.length > 20 ? "Showing the first 20 matches. Narrow your search for more." : matches.length + (matches.length === 1 ? " matching user" : " matching users")}</p>
        <ul className="divide-y rounded-md border">
          {matches.slice(0, 20).map((user) => <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0"><p className="break-words font-medium">{user.name}</p><p className="break-words text-sm text-muted-foreground">{user.email}</p></div>
            <AdminOnboardingAnswers user={user} />
          </li>)}
        </ul>
      </>}
    </>}
  </section>;
}

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/firebase";
import { readGuestNotice } from "@/lib/expedition-notice.mjs";

const guestKey = "go.guestExpedition.signal";
export const destinations = [
  ["signal", "Find the crew signal", "/expedition"],
  ["onboarding", "Complete your crew profile", "/onboarding"],
  ["learning", "Finish a Starter Pathway mission", "/education/starter-pathway"],
  ["passport", "Activate your GO Passport", "/profile/cv"],
];

export function useJourney() {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let generation = 0;
    const stop = onAuthStateChanged(auth, async user => {
      const version = ++generation;
      setState(null);
      setError("");
      try {
        let data;
        if (user) {
          const response = await fetch("/api/expedition", { headers: { Authorization: "Bearer " + await user.getIdToken() }, cache: "no-store" });
          if (!response.ok) throw Error();
          data = await response.json();
        } else {
          const noticeCompleted = readGuestNotice();
          data = { signal: localStorage.getItem(guestKey) === "yes", noticeCompleted, learning: noticeCompleted };
        }
        if (version === generation) setState({ ...data, displayName: data.displayName || user?.displayName, uid: user?.uid || null });
      } catch { if (version === generation) setError("Your expedition log could not be loaded. Reload to retry."); }
    });
    return () => { generation++; stop(); };
  }, []);
  async function logSignal() {
    const user = auth.currentUser;
    if (!state || state.uid !== (user?.uid || null)) return;
    setError("");
    try {
      if (user) {
        const response = await fetch("/api/expedition", { method: "POST", headers: { Authorization: "Bearer " + await user.getIdToken() } });
        if (!response.ok) throw Error();
      } else localStorage.setItem(guestKey, "yes");
      setState(old => old && old.uid === state.uid ? { ...old, signal: true } : old);
    } catch { setError("Signal acquired. Saving failed. Try logging it again."); }
  }
  return { state, error, logSignal };
}

export function ExpeditionProgress() {
  const { state, error } = useJourney();
  const count = destinations.filter(([id]) => state?.[id]).length;
  const percent = Math.round(count * 100 / destinations.length);
  return <section className="rounded-xl border border-white/10 p-5">
    <h2 className="text-lg font-semibold">Expedition progress</h2>
    {state ? <><p className="my-2">{percent}% · {count} of {destinations.length} onboarding milestones</p>
    <progress className="w-full accent-teal-400" aria-label="Expedition progress" value={count} max={destinations.length} /></> : <p>{error || "Reading expedition log…"}</p>}
    <Link className="mt-3 block text-sm underline" href="/expedition">Open expedition chart →</Link>
  </section>;
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { destinations } from "@/components/expedition/Journey";
import s from "./receiver.module.css";

const replies = [
  ["learning", "I want to learn how to make games.", "Starter Pathway", "Start with Notice. Look closely at a game and record what catches your attention."],
  ["onboarding", "I want to find people to build with.", "Crew profile", "Introduce your role, skills, and the kind of crew you want to join."],
  ["passport", "I’ve made something I want to share.", "GO Passport", "Add your project to your Passport and choose who can see it."],
];

export default function Reply({ callsign, state }) {
  const [choice, setChoice] = useState("");
  const [stage, setStage] = useState("choose");
  useEffect(() => {
    if (stage !== "sending") return;
    const timer = setTimeout(() => setStage("received"), 950);
    return () => clearTimeout(timer);
  }, [stage]);
  const target = replies.find(([id]) => id === choice);
  const route = destinations.find(([id]) => id === choice);
  return <>
    <blockquote className={s.transcript}>“Your signal’s clear, {callsign || "pilot"}. What are you hoping to do out here?”</blockquote>
    {stage === "choose" && <fieldset className={s.replies}><legend>Your reply</legend>
      {replies.map(([id, label]) => <label key={id}><input type="radio" name="course" checked={choice === id} onChange={() => setChoice(id)}/>{label}</label>)}
      <button disabled={!choice} onClick={() => setStage("sending")}>Transmit reply →</button>
    </fieldset>}
    <div aria-live="polite">
      {stage === "sending" && <p className={s.outgoing}>Transmitting reply…</p>}
      {stage === "received" && <div className={s.destination}><small>✦ Coordinates received</small><h2>{target[2]}</h2><p>{target[3]}</p>
        <Link href={route[2]}>Set course for {target[2]} →</Link><button onClick={() => setStage("choose")}>Change course</button></div>}
    </div>
    <details className={s.chart}><summary>View full chart</summary><ol>{destinations.map(([id,title,href]) => <li key={id}><span aria-label={state[id] ? "Complete" : "Available"}>{state[id] ? "✓" : "○"}</span>{id === "signal" ? title : <Link href={href}>{title} ↗</Link>}</li>)}</ol></details>
  </>;
}

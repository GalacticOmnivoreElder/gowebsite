"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { destinations } from "@/components/expedition/Journey";
import { noticeMission } from "@/lib/expedition-notice.mjs";
import { expeditionCourses, expeditionGalaxyHref, getExpeditionCourse } from "@/lib/expedition-courses.mjs";
import s from "./receiver.module.css";

const flightKey = "go.expedition.course";
const hasCourse = (course) => Boolean(getExpeditionCourse(course));
const groups = [...new Set(Object.values(expeditionCourses).map(course => course.group))];

function readFlight() {
  try {
    const saved = sessionStorage.getItem(flightKey);
    if (hasCourse(saved)) return { course: saved, boarded: false };
    if (saved) {
      const flight = JSON.parse(saved);
      if (hasCourse(flight?.course)) return { course: flight.course, boarded: flight.boarded === true };
    }
  } catch { /* The voyage can still be played without browser storage. */ }
  return { course: "", boarded: false };
}

function rememberFlight(course, boarded) {
  try { sessionStorage.setItem(flightKey, JSON.stringify({ course, boarded })); }
  catch { /* Keep the current flight playable if browser storage is unavailable. */ }
}

export default function Reply({ callsign, state }) {
  const [choice, setChoice] = useState("");
  const [boarded, setBoarded] = useState(false);
  const [stage, setStage] = useState("restoring");
  const focusNext = useRef(false);
  const stepHeading = useRef(null);
  const pilot = callsign || "pilot";

  useEffect(() => {
    const flight = readFlight();
    setChoice(flight.course);
    setBoarded(flight.boarded);
    setStage(flight.boarded ? "bridge" : flight.course ? "airlock" : "choose");
  }, []);
  useEffect(() => {
    if (stage !== "sending") return;
    const timer = setTimeout(() => setStage(boarded ? "bridge" : "airlock"), 950);
    return () => clearTimeout(timer);
  }, [stage, boarded]);
  useEffect(() => {
    if (focusNext.current && stepHeading.current) {
      stepHeading.current.focus();
      focusNext.current = false;
    }
  }, [stage]);

  const target = getExpeditionCourse(choice);
  const route = expeditionGalaxyHref(choice);
  const currentStep = boarded ? 2 : stage === "airlock" ? 1 : 0;

  return <>
    <ol className={s.flightLog} aria-label="First flight progress">
      {["Signal recovered", "Airlock", "On the bridge"].map((label, index) =>
        <li key={label} data-step={index <= currentStep ? "active" : "pending"}
          aria-current={index === currentStep ? "step" : undefined}>{label}</li>
      )}
    </ol>
    {stage === "choose" && <>
      <blockquote className={s.transcript}>“Your signal’s clear, {pilot}. What brings you aboard?”</blockquote>
      <fieldset className={s.replies}><legend ref={stepHeading} tabIndex={-1}>Your reply</legend>
        {groups.map(group => <fieldset key={group} className={s.courseGroup}><legend>{group}</legend>
          {Object.entries(expeditionCourses).filter(([, mission]) => mission.group === group).map(([id, mission]) => <label key={id}>
            <input type="radio" name="course" checked={choice === id} onChange={() => setChoice(id)}/>{mission.reply}
          </label>)}
        </fieldset>)}
        <button type="button" disabled={!target} onClick={() => {
          rememberFlight(choice, boarded);
          focusNext.current = true;
          setStage("sending");
        }}>Transmit reply →</button>
      </fieldset>
    </>}
    {stage === "sending" && <p role="status" className={s.outgoing}>Transmitting reply…</p>}
    {stage === "airlock" && target && <section className={s.destination} aria-labelledby="expedition-airlock">
      <div className={s.dockingPort} aria-hidden="true"><i/><i/><span/></div>
      <small>Docking collar · pressure equalized</small>
      <h2 id="expedition-airlock" ref={stepHeading} tabIndex={-1}>Airlock open</h2>
      <p>“The Omnivore is alongside. Your name’s on the manifest, {pilot}. Come aboard.”</p>
      <button type="button" onClick={() => {
        rememberFlight(choice, true);
        setBoarded(true);
        focusNext.current = true;
        setStage("bridge");
      }}>Step aboard →</button>
    </section>}
    {stage === "bridge" && target && route && <section className={s.destination} aria-labelledby="expedition-bridge">
      <small>Bridge · crew manifest</small>
      <h2 id="expedition-bridge" ref={stepHeading} tabIndex={-1}>Welcome aboard, {pilot}.</h2>
      <p>Your boarding is logged for this session. The navigator has a first mission for you.</p>
      <div className={s.missionBrief}>
        <small>First mission · {target.station}</small>
        <h3>{target.mission}</h3>
        <p>{target.brief}</p>
        <Link href={route}>{choice === "onboarding" ? "Find a crew" : choice === "explore" ? "Explore the shared Galaxy" : "Chart this route in the Galaxy"}</Link>
        {choice !== "onboarding" && choice !== "explore" && <p><Link href={target.href}>{choice === "learning" && state.noticeCompleted ? "Revisit Notice" : target.action}</Link></p>}
      </div>
      <section className={s.skillChart} aria-labelledby="expedition-skills">
        <small>Navigation console</small>
        <h3 id="expedition-skills">Skill chart</h3>
        <div className={s.skillNode} data-earned={state.noticeCompleted === true}>
          <span className={s.skillStar} aria-hidden="true">{state.noticeCompleted ? "✦" : "◇"}</span>
          <div><strong>{noticeMission.skillTitle}</strong>
            <p>{state.noticeCompleted
              ? `Practiced · ${noticeMission.badgeTitle}`
              : "Uncharted · Complete Notice to light up this skill."}</p>
            {state.noticeCompleted && !state.uid && <small>Only in this tab · not saved to a Passport</small>}
          </div>
        </div>
      </section>
      <button type="button" onClick={() => { focusNext.current = true; setStage("choose"); }}>Change course</button>
    </section>}
    <details className={s.chart}><summary>View full chart</summary><ol>{destinations.map(([id,title,href]) => <li key={id}><span aria-label={state[id] ? "Complete" : "Available"}>{state[id] ? "✓" : "○"}</span>{id === "signal" ? title : <Link href={href}>{title} ↗</Link>}</li>)}</ol></details>
  </>;
}

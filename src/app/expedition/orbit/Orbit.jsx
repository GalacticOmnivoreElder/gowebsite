"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { auth } from "@/firebase";
import { useJourney } from "@/components/expedition/Journey";
import s from "./orbit.module.css";
import { searchGalaxy } from "@/lib/expedition-galaxy.mjs";
import { expeditionCourses, expeditionGalaxyHref, getExpeditionCourse } from "@/lib/expedition-courses.mjs";

const empty = {planet:"",story:"",goal:"",beacon:false};
const key = "go.expedition.pendingOrigin";
function Origin({state, refresh}) {
  const [entry,setEntry] = useState(empty);
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(false);
  const [saved,setSaved] = useState(false);
  useEffect(() => {
    let pending;
    try {pending = JSON.parse(sessionStorage.getItem(key));} catch {}
    setEntry(state.origin || pending || empty);
  },[state]);
  function edit(field,value){setEntry(old=>({...old,[field]:value}));setSaved(false);setStatus("");}
  return <form className={s.log} onSubmit={async event=>{
    event.preventDefault();
    if (!state.uid) {
      sessionStorage.setItem(key,JSON.stringify(entry));
      location.assign("/login?redirect=%2Fexpedition%2Forbit");return;
    }
    setBusy(true);setStatus("");
    try {
      const user=auth.currentUser;
      if(user?.uid!==state.uid) throw Error();
      const response=await fetch("/api/expedition/orbit",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify(entry)});
      if(!response.ok) throw Error();
      sessionStorage.removeItem(key);setSaved(true);refresh();
    } catch {setStatus("Your entry could not be saved. Try again.");}
    finally {setBusy(false);}
  }}>
    <h2>Log your home planet</h2>
    <p>Imagine the world that shaped you as a game maker. Your answers become an origin entry in your Game Development Passport.</p>
    <label>Home planet<input required maxLength={48} placeholder="Name your world" value={entry.planet} onChange={e=>edit("planet",e.target.value)}/></label>
    <label>What brought you from there to game development?<textarea required maxLength={350} value={entry.story} onChange={e=>edit("story",e.target.value)}/></label>
    <label>What are you setting out to make or learn?<input required maxLength={160} value={entry.goal} onChange={e=>edit("goal",e.target.value)}/></label>
    {entry.planet && <blockquote><strong>Passport preview</strong><p>From {entry.planet}. {entry.story} {entry.goal && "My mission: "+entry.goal}</p></blockquote>}
    <p>New Passports start private. This entry follows the visibility of your existing Passport.</p>
    <label><input type="checkbox" checked={entry.beacon} onChange={e=>edit("beacon",e.target.checked)}/> Show my name, planet and journey stage in orbit when my profile and active Passport are public.</label>
    <button disabled={busy}>{busy?"Recording…":state.uid?"Record origin in Passport":"Sign in to record origin"}</button>
    <div role="status">{saved?<Link href="/profile/cv">Origin recorded · Open your Passport ↗</Link>:status}</div>
  </form>;
}
export default function Orbit({ missionId = null }){
  const mission = getExpeditionCourse(missionId);
  const [query,setQuery] = useState("");
  const [limit,setLimit] = useState(24);
  const {state,error}=useJourney();
  const [sky,setSky]=useState(null);
  const [failed,setFailed]=useState(false);
  const [revision,refresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setFailed(false);
    fetch("/api/expedition/orbit",{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(setSky).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[revision]);
  const matches = searchGalaxy(sky?.pilots ?? [], query);
  return <main className={s.space}><div className={s.panel}>
    <Link href="/expedition">Back to Expedition</Link>
    <h1>Shared Galaxy</h1>
    {mission
      ? <section className={s.mission} aria-labelledby="galaxy-mission">
          <span>{mission.group} / {mission.station}</span>
          <h2 id="galaxy-mission">First mission: {mission.mission.charAt(0).toLowerCase() + mission.mission.slice(1)}</h2>
          <p>{mission.brief}</p>
          <ol>{mission.steps.map(step => <li key={step}>{step}</li>)}</ol>
          <div className={s.missionActions}><Link href={mission.href}>{mission.action}</Link>
            {mission.secondary && <Link href={mission.secondary.href}>{mission.secondary.label}</Link>}</div>
        </section>
      : <p>Pick a route based on what you want to do today, or browse public GO profiles below.</p>}
    <details className={s.routeChart} open={!mission ? true : undefined}>
      <summary>{mission ? "Chart a different route" : "Choose a Galaxy route"}</summary>
      <nav aria-label="Galaxy routes">{Object.entries(expeditionCourses).map(([id, course]) =>
        <Link key={id} href={expeditionGalaxyHref(id)} aria-current={id === missionId ? "page" : undefined}>
          <strong>{course.station}</strong><span>{course.reply}</span>
        </Link>)}</nav>
    </details>
    <label className={s.search}>Search the Galaxy
      <input type="search" value={query} onChange={event=>{setQuery(event.target.value);setLimit(24);}} placeholder="Name, skill, or home planet"/>
    </label>
    <div className={s.sky}>
      <img className={s.ship} src="/galactic-omnivore-skull-v1-192.png" alt="Galactic Omnivore approaching orbit"/>
      <div className={s.beacons}>{matches.slice(0,limit).map(p=><Link key={p.id} href={"/user/"+encodeURIComponent(p.id)}>
        <b>{p.name}</b>{p.planet && <span>{p.planet}</span>}{p.skills.length > 0 && <small>{p.skills.slice(0,3).join(" · ")}</small>}
      </Link>)}</div>
    </div>
    {failed ? <p role="status">Galaxy profiles unavailable. <button onClick={()=>refresh(x=>x+1)}>Retry</button></p>
      : sky ? <p role="status">{matches.length ? matches.length + (matches.length === 1 ? " public profile" : " public profiles") : query.trim() ? "No public profiles match that search." : "No public profiles in view yet."}</p>
      : <p role="status">Scanning the Galaxy.</p>}
    {!failed && matches.length > limit && <p><button type="button" onClick={()=>setLimit(value=>value+24)}>Show more profiles</button></p>}
    {state?<Origin key={state.uid || "guest"} state={state} refresh={()=>refresh(x=>x+1)}/>:<p>{error || "Opening ship’s log…"}</p>}
  </div></main>;
}

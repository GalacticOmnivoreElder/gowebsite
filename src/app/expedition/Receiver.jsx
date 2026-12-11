"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Reply from "./Reply";
import { useJourney } from "@/components/expedition/Journey";
import s from "./receiver.module.css";

function wave(frequency, phase) {
  return Array.from({ length: 361 }, (_, x) => {
    const angle = x / 360 * Math.PI * frequency / 8 + phase * Math.PI / 8;
    return x + "," + (72 - Math.sin(angle) * 48 * Math.sin(Math.PI * x / 360)).toFixed(2);
  }).join(" ");
}

export default function Receiver() {
  const audioRef = useRef(null);
  const audioTimer = useRef(null);
  const [muted, setMuted] = useState(false);
  const [visitor, setVisitor] = useState(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [frequency, setFrequency] = useState(64);
  const [phase, setPhase] = useState(0);
  const [captured, setCaptured] = useState(false);
  const { state, error, logSignal } = useJourney();
  const [replay, setReplay] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let number = sessionStorage.getItem("go.receiver.id") || localStorage.getItem("go.receiver.id");
    if (!number) number = String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000);
    localStorage.setItem("go.receiver.id", number);
    setVisitor({ number: Number(number), name: localStorage.getItem("go.receiver.name") || "" });
  }, []);
  useEffect(() => () => clearTimeout(audioTimer.current), []);
  function tune(value) {
    (captured ? setPhase : setFrequency)(value);
    const audio = audioRef.current;
    if (!audio || muted) return;
    audio.volume = 0.45;
    audio.play().catch(() => {});
    clearTimeout(audioTimer.current);
    audioTimer.current = setTimeout(() => { audio.pause(); audio.currentTime = 0; }, 500);
  }
  const seed = visitor?.number || 0;
  const carrier = 75 + seed % 17;
  const offset = 3 + Math.floor(seed / 17) % 10;
  const distance = captured ? Math.min(Math.abs(phase - offset), 16 - Math.abs(phase - offset)) : Math.abs(carrier - frequency);
  const quality = Math.max(2, 100 - distance * (captured ? 12 : 4));
  const callsign = state?.uid ? state.displayName || "GO member" : visitor?.name || (visitor && "Visitor N" + visitor.number);
  return <main className={s.bridge}>
    <header><strong>GO / Expedition</strong><div className={s.headerActions}><button type="button" onClick={() => {
      if (!state?.uid) { window.location.assign("/expedition/restart"); return; }
      sessionStorage.removeItem("go.expedition.course");
      setCaptured(false);
      setFrequency(64);
      setPhase(0);
      setEditing(false);
      setReplay(true);
    }} disabled={!state || busy}>Reset experience</button><Link href="/classic">GO Classic ↗</Link></div></header>
    <audio ref={audioRef} src="/audio/expedition-tuning.mp4" loop preload="none" />
    <section className={s.instrument}>
      <div className={s.identity}><span className={s.lamp}/> <strong>{callsign || "Connecting…"}</strong>
        <small>{state?.uid ? "Crew member" : "Guest pilot"}</small>
        {visitor && state && !state.uid && <button onClick={() => { setName(visitor.name); setEditing(!editing); }}>{editing ? "Cancel" : "Set callsign"}</button>}
      </div>
      {editing && !state?.uid && <form className={s.rename} onSubmit={event => {
        event.preventDefault();
        localStorage.setItem("go.receiver.name", name.trim());
        setVisitor({ ...visitor, name: name.trim() });
        setEditing(false);
      }}><label htmlFor="callsign">Your name or callsign</label><input id="callsign" maxLength={40} value={name} onChange={e => setName(e.target.value)} autoFocus/><button>Save name</button></form>}
      <div className={s.contact} style={{"--clarity": state?.signal && !replay ? 1 : .18 + quality / 180}}>
        <img src="/galactic-omnivore-skull-v1-192.png" alt="" width="72" height="72"/>
        <div><p className={s.kicker}>Deep space / Incoming transmission</p>
        <h1>{state?.signal && !replay ? "Message received." : captured ? "Voice contact." : "Someone is calling."}</h1></div>
      </div>
      {state?.signal && !replay ? <>
        <Link href="/expedition/orbit" className={s.orbitLink}>Enter shared orbit ↗</Link>
        <Reply key={state.uid || "guest"} callsign={callsign} state={state}/>
        {!state.uid && <small>This signal is saved on this browser for guest play.</small>}
      </> : <>
        <blockquote className={s.transcript} aria-live="polite">“{captured ? (distance === 0 ? "Channel clear. Accept my transmission, pilot." : "Hold this channel. My coordinates are in the next pulse.") : distance <= 4 ? "… this is the Galactic Omnivore … I have a chart for you …" : "… anyone receiving … beyond the last relay …"}”</blockquote>
        <p>{captured ? "Shift the cyan pulses until their peaks line up with the amber transmission." : "A faint carrier is repeating beyond the last relay. Tune in to recover the message and navigation chart."}</p>
        <div className={s.scope} data-lock={distance === 0}>
          <svg viewBox="0 0 360 144" aria-hidden="true"><polyline points={wave(carrier, captured ? offset : 0)} stroke="#ffc081" strokeDasharray="3 4"/><polyline points={wave(frequency, phase)} stroke="#71f4e2"/></svg>
          <output>{quality}% {captured ? "alignment" : "reception"}</output>
        </div>
        <div className={s.meter} aria-hidden="true"><i style={{width:quality+"%"}}/></div>
        <label htmlFor="tuner">{captured ? "Pulse phase" : "Receiver frequency"} · {captured ? phase * 22.5 + "°" : frequency + " MHz"}</label>
        <input id="tuner" type="range" min={captured ? 0 : 60} max={captured ? 15 : 96} step="1" value={captured ? phase : frequency} onChange={e => tune(Number(e.target.value))}/>
        <button type="button" aria-pressed={muted} onClick={() => { setMuted(!muted); if (!muted && audioRef.current) { clearTimeout(audioTimer.current); audioRef.current.pause(); audioRef.current.currentTime = 0; } }}>{muted ? "Enable tuning sound" : "Mute tuning sound"}</button>
        <p role="status">{distance === 0 ? (captured ? "Pulses synchronized. Ready to log." : "Carrier isolated. Ready to capture.") : captured ? "Match the pulse timing. Watch the alignment meter." : "Sweep the band. Match the number of amber peaks."}</p>
        <button disabled={distance !== 0 || busy || !state || !visitor} onClick={async () => {
          if (!captured) { setCaptured(true); return; }
          setBusy(true); try { await logSignal(); setReplay(false); } finally { setBusy(false); }
        }}>{captured ? "Receive transmission →" : "Capture carrier →"}</button>
      </>}
      {error && <p role="alert">{error}</p>}
    </section>
  </main>;
}

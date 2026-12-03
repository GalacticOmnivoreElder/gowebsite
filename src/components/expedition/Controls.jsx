"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Compass } from "lucide-react";
import { usePathname } from "next/navigation";

const key = "go.hideExpeditionLauncher";
function subscribe(callback) {
  window.addEventListener("storage", callback);
  window.addEventListener(key, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(key, callback);
  };
}
function hidden() { return localStorage.getItem(key) === "yes"; }
function useHidden() { return useSyncExternalStore(subscribe, hidden, () => false); }

export function ExpeditionToggle() {
  const off = useHidden();
  return <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm">
    <input type="checkbox" checked={!off} onChange={() => {
      localStorage.setItem(key, off ? "no" : "yes");
      window.dispatchEvent(new Event(key));
    }} /> Show expedition shortcut
  </label>;
}

export function ExpeditionLauncher() {
  const off = useHidden();
  const pathname = usePathname();
  if (off || pathname === "/expedition") return null;
  return <Link href="/expedition" aria-label="Start expedition" title="Start expedition"
    className="group fixed right-0 top-[58%] z-40 flex min-h-11 items-center gap-2 rounded-l-full border border-white/20 bg-slate-950/90 px-3 text-xs text-teal-100 shadow-lg focus-visible:ring-2">
    <Compass size={18} aria-hidden="true" /><span className="sr-only group-hover:not-sr-only group-focus-visible:not-sr-only">Start expedition</span>
  </Link>;
}

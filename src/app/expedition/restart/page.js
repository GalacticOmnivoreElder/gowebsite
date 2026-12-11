"use client";

import { useEffect } from "react";
import { guestNoticeKey } from "@/lib/expedition-notice.mjs";

export default function RestartExpedition() {
  useEffect(() => {
    for (const key of ["go.guestExpedition.signal", "go.receiver.id", "go.receiver.name", "go.expedition.course"]) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    sessionStorage.removeItem(guestNoticeKey);
    window.location.replace("/expedition");
  }, []);

  return <p role="status">Restarting your guest expedition…</p>;
}

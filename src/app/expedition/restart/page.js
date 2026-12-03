"use client";

import { useEffect } from "react";

export default function RestartExpedition() {
  useEffect(() => {
    for (const key of ["go.guestExpedition.signal", "go.receiver.id", "go.receiver.name"]) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    window.location.replace("/expedition");
  }, []);

  return <p role="status">Restarting your guest expedition…</p>;
}

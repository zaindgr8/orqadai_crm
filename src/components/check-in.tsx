"use client";

import { useTransition } from "react";
import { checkInAction, checkOutAction } from "@/app/(app)/team-actions";

function time(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" });
}

/** One-tap start and end of the working day. */
export function CheckIn({ checkInAt, checkOutAt }: { checkInAt: string | null; checkOutAt: string | null }) {
  const [pending, start] = useTransition();

  const checkIn = () =>
    start(async () => {
      const coords = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
        if (!("geolocation" in navigator)) return resolve(null);
        navigator.geolocation.getCurrentPosition(
          (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
          () => resolve(null),
          { timeout: 5000, maximumAge: 300_000 },
        );
      });
      await checkInAction(coords);
    });

  if (!checkInAt) {
    return (
      <button onClick={checkIn} disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-white/80 hover:bg-white/10">
        <span className="h-2 w-2 rounded-full bg-slate-400" /> {pending ? "Checking in…" : "Check in for today"}
      </button>
    );
  }
  if (!checkOutAt) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-white/70">
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-mint" /> In since {time(checkInAt)}
        </span>
        <button onClick={() => start(() => checkOutAction())} disabled={pending} className="font-medium text-white hover:underline">
          {pending ? "…" : "Check out"}
        </button>
      </div>
    );
  }
  return (
    <p className="rounded-lg bg-white/5 px-3 py-2 text-center text-xs text-white/50">
      Day done · {time(checkInAt)}–{time(checkOutAt)}
    </p>
  );
}

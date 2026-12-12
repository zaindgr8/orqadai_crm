"use client";

import { useRef, useState } from "react";

// The product demo on the landing page. Nothing downloads until the visitor
// presses play, so the page stays fast.
export function DemoVideo({ src, poster, label }: { src: string; poster: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function play() {
    setStarted(true);
    const v = ref.current;
    if (v) void v.play().catch(() => {});
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-ink shadow-[0_30px_80px_-30px_rgba(20,20,40,0.45)] md:rounded-3xl">
      <video
        ref={ref}
        className="block aspect-video w-full"
        src={src}
        poster={poster}
        preload="none"
        playsInline
        controls={started}
        aria-label={label}
      />
      {!started && (
        <button
          type="button"
          onClick={play}
          aria-label={`Play: ${label}`}
          className="group absolute inset-0 flex items-center justify-center bg-ink/25 transition hover:bg-ink/15"
        >
          <span className="flex items-center gap-3 rounded-full bg-coral py-3 pl-2 pr-5 text-base font-bold text-ink shadow-lg transition group-hover:scale-105 md:py-4 md:pl-4 md:pr-7 md:text-lg">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-white md:h-12 md:w-12">
              <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5 md:h-6 md:w-6" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" /></svg>
            </span>
            <span><span className="hidden sm:inline">Watch the demo · </span>1:44</span>
          </span>
        </button>
      )}
    </div>
  );
}

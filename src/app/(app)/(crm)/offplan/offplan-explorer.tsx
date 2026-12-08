"use client";

import { useCallback, useState, type ReactNode } from "react";
import { OffplanMap, type MapPin } from "./offplan-map";

const LIMIT = 120;

/** Map + project list that follow each other: move the map and the list shows what's in view; hover a card and its pin lights up. */
export function OffplanExplorer({ pins, cards }: { pins: MapPin[]; cards: { id: number; node: ReactNode }[] }) {
  const [inView, setInView] = useState<Set<number> | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const onView = useCallback((ids: number[] | null) => {
    setInView(ids ? new Set(ids) : null);
    setShowAll(false);
  }, []);

  const filtered = inView && !showAll ? cards.filter((c) => inView.has(c.id)) : cards;
  const list = filtered.slice(0, LIMIT);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="xl:sticky xl:top-6 xl:order-2 xl:self-start">
        <OffplanMap pins={pins} height="h-[55vh] xl:h-[calc(100vh-3rem)]" highlight={hover} onView={onView} />
      </div>
      <div>
        {inView && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm shadow-sm ring-1 ring-line">
            <span>
              {showAll ? (
                <>Showing all {cards.length.toLocaleString()} projects</>
              ) : (
                <><b>{filtered.length.toLocaleString()}</b> of {cards.length.toLocaleString()} projects in this map area</>
              )}
            </span>
            <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => setShowAll((s) => !s)}>
              {showAll ? "Only this area" : "Show all"}
            </button>
          </div>
        )}
        {list.length === 0 ? (
          <div className="card p-10 text-center text-sm text-slate-500">No projects in this part of the map. Zoom out or drag to another area.</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {list.map((c) => (
              <div key={c.id} className="flex" onMouseEnter={() => setHover(c.id)} onMouseLeave={() => setHover((h) => (h === c.id ? null : h))}>
                <div className="flex w-full flex-col [&>*]:flex-1">{c.node}</div>
              </div>
            ))}
          </div>
        )}
        {filtered.length > LIMIT && (
          <p className="mt-4 text-center text-xs text-slate-500">
            Showing {LIMIT} of {filtered.length.toLocaleString()}. Zoom the map in or narrow the filters to see the rest.
          </p>
        )}
      </div>
    </div>
  );
}

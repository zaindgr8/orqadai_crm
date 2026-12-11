"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/icons";

type Item = { group: string; icon: IconName; title: string; sub?: string; href: string };

/** Search and jump anywhere: Cmd+K (Ctrl+K on Windows), or the Search button in the sidebar. */
export function CommandMenu({ pages, crm }: { pages: { href: string; label: string; icon: IconName }[]; crm: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; hits: Item[]; failed?: boolean }>({ q: "", hits: [] });
  const [at, setAt] = useState(0);

  const open = useCallback(() => {
    setQ("");
    setAt(0);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const close = () => dialog.current?.close();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const term = q.trim();
  useEffect(() => {
    if (!crm || term.length < 2) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: stop.signal });
        if (!r.ok) throw new Error();
        setFound({ q: term, hits: (await r.json()).hits });
        setAt(0);
      } catch {
        if (!stop.signal.aborted) setFound({ q: term, hits: [], failed: true });
      }
    }, 180);
    return () => {
      clearTimeout(t);
      stop.abort();
    };
  }, [term, crm]);

  const low = term.toLowerCase();
  const actions: Item[] = crm
    ? [
        { group: "Actions", icon: "plus", title: "Add lead", href: "/leads/new" },
        { group: "Actions", icon: "wallet", title: "Record a deal", href: "/deals/new" },
        { group: "Actions", icon: "building", title: "Add listing", href: "/listings/new" },
        { group: "Actions", icon: "leads", title: "Lead board", href: "/leads?layout=board" },
        { group: "Actions", icon: "inbox", title: "Import leads", href: "/leads/import" },
      ]
    : [];
  const go: Item[] = pages.map((p) => ({ group: "Go to", icon: p.icon, title: p.label, href: p.href }));
  const local = [...actions, ...go].filter((i) => !low || i.title.toLowerCase().includes(low));
  const searching = crm && term.length >= 2;
  const hits = searching && found.q === term ? found.hits : [];
  const items = [...hits, ...local];
  const current = Math.min(at, items.length - 1);

  function pick(i: Item) {
    close();
    router.push(i.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!items.length) return;
      const next = (current + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      setAt(next);
      document.getElementById(`cmdk-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && items[current]) {
      e.preventDefault();
      pick(items[current]);
    }
  }

  return (
    <>
      <button type="button" onClick={open} className="mx-3 mb-3 flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-sm text-white/60 hover:bg-white/10 hover:text-white">
        <Icon name="search" className="h-4 w-4 shrink-0" />
        <span className="flex-1 text-left">Search</span>
        <kbd className="hidden rounded bg-white/10 px-1.5 py-0.5 font-sans text-[10px] md:inline">⌘K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search"
        onClick={(e) => e.target === dialog.current && close()}
        className="mx-auto mt-[10vh] w-[min(40rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/50"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Icon name="search" className="h-5 w-5 shrink-0 text-slate-400" />
          <input
            autoFocus
            value={q}
            onChange={(e) => { setQ(e.target.value); setAt(0); }}
            onKeyDown={onKeyDown}
            placeholder={crm ? "Search leads, phone numbers, listings, deals…" : "Go to…"}
            role="combobox"
            aria-expanded
            aria-controls="cmdk-list"
            aria-activedescendant={items.length ? `cmdk-${current}` : undefined}
            aria-label="Search"
            className="h-14 flex-1 bg-transparent text-base outline-none"
          />
          <button type="button" onClick={close} className="rounded border border-line px-1.5 py-0.5 text-[11px] text-slate-500">Esc</button>
        </div>
        <div id="cmdk-list" role="listbox" aria-label="Results" className="max-h-[min(26rem,60vh)] overflow-y-auto p-2">
          {items.map((i, n) => (
            <div key={`${i.group}-${i.href}-${n}`}>
              {items[n - 1]?.group !== i.group && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{i.group}</p>}
              <div
                id={`cmdk-${n}`}
                role="option"
                aria-selected={n === current}
                onClick={() => pick(i)}
                onMouseMove={() => n !== at && setAt(n)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${n === current ? "bg-canvas" : ""}`}
              >
                <Icon name={i.icon} className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{i.title}</span>
                {i.sub && <span className="max-w-[50%] truncate text-xs text-slate-500">{i.sub}</span>}
              </div>
            </div>
          ))}
          <p role="status" className="px-3 text-center text-sm text-slate-500">
            {searching && found.q !== term ? <span className="block py-3">Searching…</span>
              : searching && found.failed ? <span className="block py-3">Couldn&apos;t search just now. Try again.</span>
              : !items.length ? <span className="block py-6">Nothing matches “{term}”.</span> : null}
          </p>
        </div>
      </dialog>
    </>
  );
}

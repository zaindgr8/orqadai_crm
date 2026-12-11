"use client";

import { useEffect, useState } from "react";

// What each Engage screen last showed, kept in this tab's memory: coming back to a screen shows it
// straight away while the latest loads. Never written to disk, and dropped when the account changes.
const memory = new Map<string, unknown>();
let owner = "";

/** useState that starts from what this screen showed last time. */
export function useRemembered<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => (memory.has(key) ? (memory.get(key) as T) : initial));
  useEffect(() => {
    if (value !== initial || memory.has(key)) memory.set(key, value);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `initial` may be a new object each render
  }, [key, value]);
  return [value, setValue] as const;
}

function Owned({ id, children }: { id: string; children: React.ReactNode }) {
  // Before any screen below reads it: another person or workspace starts with nothing remembered.
  useState(() => {
    if (typeof window === "undefined" || owner === id) return;
    memory.clear();
    owner = id;
  });
  return children;
}

export function EngageMemory({ id, children }: { id: string; children: React.ReactNode }) {
  return <Owned key={id} id={id}>{children}</Owned>;
}

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function AgentFilter({ agents, value }: { agents: { id: string; name: string }[]; value: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <select
      aria-label="Team member"
      value={value ?? ""}
      onChange={(e) => {
        const next = new URLSearchParams(params);
        if (e.target.value) next.set("agent", e.target.value);
        else next.delete("agent");
        router.push(`${pathname}?${next.toString()}`);
      }}
      className="h-9 rounded-lg border border-white/15 bg-white/10 px-3 text-sm text-white outline-none backdrop-blur focus:border-brand [&>option]:text-ink"
    >
      <option value="">Whole team</option>
      {agents.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </select>
  );
}

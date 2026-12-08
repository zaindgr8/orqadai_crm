import type { Metadata } from "next";
import Link from "next/link";
import { seoSession, projectOr404 } from "@/server/seo/access";
import { marketLabel } from "@/server/seo/dataforseo";
import { ProjectTabs } from "./tabs";

export const metadata: Metadata = { title: "SEO project" };

/** A project's header and tabs, shared by all its pages. */
export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const s = await seoSession();
  const p = await projectOr404(s.org.id, (await params).id);
  return (
    <>
      <Link href="/seo" className="text-sm text-slate-500 hover:text-brand">
        ← All websites
      </Link>
      <div className="mb-4 mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">{p.name}</h1>
          <p className="text-sm text-slate-500">
            <a href={`https://${p.domain}`} target="_blank" rel="noreferrer" className="hover:text-brand">
              {p.domain}
            </a>{" "}
            · Google {marketLabel(p.locationCode)} · {p.languageCode.toUpperCase()}
          </p>
        </div>
      </div>
      <ProjectTabs id={p.id} />
      <div className="mt-6">{children}</div>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { canManage, requireUser } from "@/server/auth";
import { ProjectForm } from "../project-forms";

export const metadata: Metadata = { title: "Add project" };

export default async function NewProjectPage() {
  const session = await requireUser();
  if (!canManage(session.user.role)) redirect("/projects");
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/projects" className="text-sm text-slate-500 hover:text-ink">← All projects</Link>
      <h1 className="mb-6 mt-3 text-2xl font-bold">Add project</h1>
      <ProjectForm project={null} />
    </div>
  );
}

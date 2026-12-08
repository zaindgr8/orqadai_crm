import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { canManage, requireUser } from "@/server/auth";
import { ProjectForm } from "../../project-forms";

export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({ params }: PageProps<"/projects/[id]/edit">) {
  const session = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  if (!canManage(session.user.role)) redirect(`/projects/${id}`);
  const [project] = await db.select().from(schema.projects).where(and(eq(schema.projects.id, id), eq(schema.projects.orgId, session.org.id))).limit(1);
  if (!project) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/projects/${id}`} className="text-sm text-slate-500 hover:text-ink">← Back to project</Link>
      <h1 className="mb-6 mt-3 text-2xl font-bold">Edit {project.name}</h1>
      <ProjectForm project={project} />
    </div>
  );
}

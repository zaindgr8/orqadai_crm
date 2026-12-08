import { seoSession, projectOr404 } from "@/server/seo/access";
import { LANGUAGES, MARKETS } from "@/server/seo/dataforseo";
import { deleteProjectAction, updateProjectAction } from "../../actions";
import { ProjectForm } from "../../project-form";

export default async function ProjectSettings({ params }: { params: Promise<{ id: string }> }) {
  const s = await seoSession();
  const p = await projectOr404(s.org.id, (await params).id);
  if (!s.manager) return <p className="card p-5 text-sm text-slate-500">Only owners and managers can change a project&apos;s settings.</p>;
  return (
    <>
      <section className="card mb-6 p-5">
        <h2 className="mb-4 font-semibold">Project settings</h2>
        <ProjectForm
          action={updateProjectAction.bind(null, p.id)}
          values={{ name: p.name, domain: p.domain, brand: p.brand ?? "", locationCode: p.locationCode, languageCode: p.languageCode, competitors: p.competitors.join(", ") }}
          markets={MARKETS}
          languages={LANGUAGES}
          submit="Save"
        />
      </section>
      <section className="card border-rose-200 p-5">
        <h2 className="font-semibold">Delete this project</h2>
        <p className="mt-1 text-sm text-slate-500">Removes its tracked keywords, ranking history and saved reports. This can&apos;t be undone.</p>
        <form action={deleteProjectAction.bind(null, p.id)} className="mt-3">
          <button className="btn-secondary text-coral-dark">Delete project</button>
        </form>
      </section>
    </>
  );
}

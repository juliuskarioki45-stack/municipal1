"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, LoaderCircle, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

type ReviewItem = {
  id: string;
  project_id: string;
  review_round: number;
  stage: "Department" | "Finance";
  status: "Pending" | "Approved" | "Rejected" | "Returned";
  comments: string | null;
  created_at: string;
};
type ProjectItem = { id: string; project_reference: string; name: string; status: string; estimated_budget: number; location: string | null; department_id: string | null };
type ScopedGrant = { permission: string; departmentId: string | null; projectId: string | null };

export function ReviewWorkspace({ permissions, scopedGrants }: { permissions: string[]; scopedGrants: ScopedGrant[] }) {
  const supabase = useMemo(() => createClient(), []);
  const canDepartment = permissions.includes("review_department_projects");
  const canFinance = permissions.includes("review_financial_projects");
  const canFinal = permissions.includes("approve_projects") || scopedGrants.some((grant) => grant.permission === "approve_projects" && !grant.departmentId && !grant.projectId);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [{ data: reviewData, error: reviewError }, { data: projectData, error: projectError }] = await Promise.all([
      supabase.from("project_reviews").select("id,project_id,review_round,stage,status,comments,created_at").eq("status", "Pending").order("created_at", { ascending: true }),
      supabase.from("projects").select("id,project_reference,name,status,estimated_budget,location,department_id").in("status", ["Submitted", "Under Department Review", "Under Financial Review", "Pending Final Approval"]).order("created_at", { ascending: true }),
    ]);
    if (reviewError || projectError) setError(reviewError?.message ?? projectError?.message ?? "Could not load review queue");
    setReviews((reviewData ?? []) as ReviewItem[]);
    setProjects((projectData ?? []) as ProjectItem[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);
  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);
  const availableReviews = reviews.filter((review) => {
    const project = projectMap.get(review.project_id);
    if (!project) return false;
    const permission = review.stage === "Department" ? "review_department_projects" : "review_financial_projects";
    if (review.stage === "Department" ? canDepartment : canFinance) return true;
    return scopedGrants.some((grant) => grant.permission === permission && (
      (!grant.departmentId && !grant.projectId)
      || grant.projectId === project.id
      || (grant.departmentId !== null && grant.departmentId === project.department_id)
    ));
  });
  const finalProjects = projects.filter((project) => project.status === "Pending Final Approval" && canFinal);

  async function review(item: ReviewItem, decision: "Approved" | "Rejected" | "Returned") {
    const note = comments[item.id]?.trim() ?? "";
    if (decision !== "Approved" && !note) { toast.error("Add a comment before returning or rejecting this project."); return; }
    setBusy(item.id);
    const { error: actionError } = await supabase.rpc("review_project_stage", {
      p_project_id: item.project_id, p_stage: item.stage, p_decision: decision, p_comments: note || null,
    });
    if (actionError) toast.error(actionError.message);
    else { toast.success(`${item.stage} review recorded`); await load(); }
    setBusy(null);
  }

  async function finalDecision(project: ProjectItem, action: "Approved" | "Rejected" | "Returned") {
    const note = comments[project.id]?.trim() ?? "";
    if (action !== "Approved" && !note) { toast.error("Add a comment before returning or rejecting this project."); return; }
    setBusy(project.id);
    const { error: actionError } = await supabase.rpc("submit_project_approval", {
      p_project_id: project.id, p_action: action, p_comments: note || null, p_rejection_reason: note || null,
    });
    if (actionError) toast.error(actionError.message);
    else { toast.success(`Final decision recorded: ${action}`); await load(); }
    setBusy(null);
  }

  return (
    <main className="min-h-[calc(100vh-61px)] bg-[#101011] px-4 py-7 text-slate-100 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Governance</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">Project reviews</h1><p className="mt-1 text-sm text-slate-400">Department and finance reviews run in parallel. Final approval follows both.</p></div>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">{availableReviews.length + finalProjects.length} actions waiting</span>
        </header>
        {error && <div role="alert" className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/10 p-4 text-sm text-rose-200">{error}<p className="mt-1 text-xs text-rose-200/70">Apply the latest Supabase migrations if this workflow has not been installed.</p></div>}
        {loading ? <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-400"><LoaderCircle className="animate-spin" size={18}/>Loading review queue…</div> : (
          <div className="space-y-8">
            <section>
              <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Department and finance reviews</h2><span className="text-xs text-slate-500">{availableReviews.length} pending</span></div>
              {availableReviews.length ? <div className="grid gap-4 xl:grid-cols-2">{availableReviews.map((item) => {
                const project = projectMap.get(item.project_id);
                if (!project) return null;
                return <article key={item.id} className="rounded-2xl border border-white/[0.09] bg-[#171718] p-5 shadow-xl shadow-black/10">
                  <div className="flex items-start justify-between gap-4"><div><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.stage === "Finance" ? "bg-blue-400/10 text-blue-300" : "bg-violet-400/10 text-violet-300"}`}>{item.stage} review</span><h3 className="mt-3 text-base font-semibold">{project.name}</h3><p className="mt-1 text-xs text-slate-500">{project.project_reference} · Round {item.review_round}{project.location ? ` · ${project.location}` : ""}</p></div><div className="text-right"><p className="text-[10px] uppercase tracking-wider text-slate-500">Estimated budget</p><p className="mt-1 text-sm font-semibold text-slate-200">{new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(Number(project.estimated_budget))}</p></div></div>
                  <label className="mt-5 block text-xs font-medium text-slate-400">Review note<textarea value={comments[item.id] ?? ""} onChange={(event) => setComments((current) => ({ ...current, [item.id]: event.target.value }))} rows={2} placeholder="Add context for the project record…" className="mt-2 w-full resize-y rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-emerald-400/50"/></label>
                  <div className="mt-4 flex flex-wrap justify-end gap-2"><button disabled={busy === item.id} onClick={() => void review(item, "Returned")} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/20 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-200/10 disabled:opacity-50"><RotateCcw size={14}/>Return</button><button disabled={busy === item.id} onClick={() => void review(item, "Rejected")} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300/20 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-200/10 disabled:opacity-50"><X size={14}/>Reject</button><button disabled={busy === item.id} onClick={() => void review(item, "Approved")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-[#07130e] hover:bg-emerald-300 disabled:opacity-50"><Check size={14}/>Approve lane</button></div>
                </article>;
              })}</div> : <EmptyState title="No review lanes waiting" detail="When a project is submitted, authorised department and finance reviewers will see it here."/>}
            </section>
            {canFinal && <section><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Final approval</h2><span className="text-xs text-slate-500">{finalProjects.length} ready</span></div>{finalProjects.length ? <div className="grid gap-4 xl:grid-cols-2">{finalProjects.map((project) => <article key={project.id} className="rounded-2xl border border-amber-300/15 bg-[#171718] p-5"><div className="flex items-start justify-between gap-3"><div><span className="rounded-full bg-amber-300/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200">Both lanes approved</span><h3 className="mt-3 text-base font-semibold">{project.name}</h3><p className="mt-1 text-xs text-slate-500">{project.project_reference}</p></div><p className="text-sm font-semibold">{new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(Number(project.estimated_budget))}</p></div><label className="mt-5 block text-xs font-medium text-slate-400">Decision note<textarea value={comments[project.id] ?? ""} onChange={(event) => setComments((current) => ({ ...current, [project.id]: event.target.value }))} rows={2} placeholder="Optional for approval; required for return or rejection" className="mt-2 w-full resize-y rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-emerald-400/50"/></label><div className="mt-4 flex justify-end gap-2"><button disabled={busy === project.id} onClick={() => void finalDecision(project, "Returned")} className="rounded-lg border border-amber-300/20 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-200/10">Return</button><button disabled={busy === project.id} onClick={() => void finalDecision(project, "Rejected")} className="rounded-lg border border-rose-300/20 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-200/10">Reject</button><button disabled={busy === project.id} onClick={() => void finalDecision(project, "Approved")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-[#07130e] hover:bg-emerald-300"><Check size={14}/>Approve project</button></div></article>)}</div> : <EmptyState title="No projects awaiting final approval" detail="Projects appear here after both review lanes have approved the current round."/>}</section>}
          </div>
        )}
      </div>
    </main>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-5 text-center"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.05] text-slate-400"><Check size={18}/></span><h3 className="mt-3 text-sm font-medium text-slate-200">{title}</h3><p className="mt-1 max-w-md text-xs leading-5 text-slate-500">{detail}</p></div>;
}

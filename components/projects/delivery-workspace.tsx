"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, FileImage, FileText, ListPlus, LoaderCircle, Plus, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

type Project = { id: string; project_reference: string; name: string; status: string; completion_percentage: number };
type Activity = { id: string; name: string; status: string; completion_percentage: number; planned_start: string | null; planned_end: string | null; budget_amount: number | null };
type Milestone = { id: string; name: string; status: string; target_date: string; completion_percentage: number };
type Progress = { id: string; update_date: string; planned_percentage: number; actual_percentage: number; work_completed: string | null; challenges: string | null; next_steps: string | null; status?: string; review_comments?: string | null };
type Evidence = { id: string; title: string | null; file_name: string; storage_path: string; mime_type?: string | null; caption?: string | null; created_at: string };
type Tab = "activities" | "milestones" | "progress" | "documents" | "photos";
const cls = "rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-400/50";

export function DeliveryWorkspace({ canManageProjects, canMonitor, canReviewProgress }: { canManageProjects: boolean; canMonitor: boolean; canReviewProgress: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [documents, setDocuments] = useState<Evidence[]>([]);
  const [photos, setPhotos] = useState<Evidence[]>([]);
  const [tab, setTab] = useState<Tab>("activities");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [reviewComments, setReviewComments] = useState("");

  const load = useCallback(async () => {
    if (!projectId) return;
    const [a, m, p, d, ph] = await Promise.all([
      supabase.from("project_activities").select("id,name,status,completion_percentage,planned_start,planned_end,budget_amount").eq("project_id", projectId).order("planned_start"),
      supabase.from("project_milestones").select("id,name,status,target_date,completion_percentage").eq("project_id", projectId).order("target_date"),
      supabase.from("project_progress_updates").select("id,update_date,planned_percentage,actual_percentage,work_completed,challenges,next_steps,status,review_comments").eq("project_id", projectId).order("update_date", { ascending: false }),
      supabase.from("project_documents").select("id,title,file_name,storage_path,mime_type,created_at").eq("project_id", projectId).order("created_at", { ascending: false }),
      supabase.from("project_photos").select("id,title,file_name,storage_path,caption,created_at").eq("project_id", projectId).order("created_at", { ascending: false }),
    ]);
    const firstError = [a.error, m.error, p.error, d.error, ph.error].find(Boolean);
    if (firstError) toast.error(firstError.message);
    setActivities((a.data ?? []) as Activity[]); setMilestones((m.data ?? []) as Milestone[]);
    setProgress((p.data ?? []) as Progress[]); setDocuments((d.data ?? []) as Evidence[]); setPhotos((ph.data ?? []) as Evidence[]);
  }, [projectId, supabase]);

  useEffect(() => {
    let active = true;
    void supabase.from("projects").select("id,project_reference,name,status,completion_percentage").order("created_at", { ascending: false }).then(({ data, error }) => {
      if (!active) return;
      if (error) toast.error(error.message);
      const rows = (data ?? []) as Project[];
      setProjects(rows); setProjectId(rows[0]?.id ?? ""); setLoading(false);
    });
    return () => { active = false; };
  }, [supabase]);
  useEffect(() => { void load(); }, [load]);

  async function addActivity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("project_activities").insert({ project_id: projectId, created_by: user?.id, name: String(form.get("name")), description: String(form.get("description") || "") || null, wbs_code: String(form.get("wbs_code") || "") || null, planned_start: String(form.get("planned_start") || "") || null, planned_end: String(form.get("planned_end") || "") || null, budget_amount: form.get("budget_amount") ? Number(form.get("budget_amount")) : null });
    if (error) toast.error(error.message); else { toast.success("Activity added to project plan"); formElement.reset(); await load(); }
    setBusy(false);
  }

  async function addMilestone(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement); setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("project_milestones").insert({ project_id: projectId, created_by: user?.id, name: String(form.get("name")), description: String(form.get("description") || "") || null, target_date: String(form.get("target_date")) });
    if (error) toast.error(error.message); else { toast.success("Milestone added"); formElement.reset(); await load(); }
    setBusy(false);
  }

  async function addProgress(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement); setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    const actual = Number(form.get("actual_percentage"));
    const { error } = await supabase.from("project_progress_updates").insert({ project_id: projectId, created_by: user?.id, update_date: String(form.get("update_date")), planned_percentage: Number(form.get("planned_percentage")), actual_percentage: actual, work_completed: String(form.get("work_completed")), challenges: String(form.get("challenges") || "") || null, next_steps: String(form.get("next_steps") || "") || null });
    if (error) toast.error(error.message); else {
      toast.success("Monthly progress submitted"); formElement.reset(); await load();
    }
    setBusy(false);
  }

  async function reviewProgress(updateId: string, decision: "Approved" | "Returned") {
    if (decision === "Returned" && !reviewComments.trim()) { toast.error("Add a comment explaining what needs correction."); return; }
    setBusy(true);
    const { error } = await supabase.rpc("review_project_progress", { p_update_id: updateId, p_decision: decision, p_comments: reviewComments.trim() || null });
    if (error) toast.error(error.message);
    else {
      toast.success(decision === "Approved" ? "Progress approved" : "Progress returned for correction");
      setReviewComments("");
      await load();
      const { data } = await supabase.from("projects").select("completion_percentage").eq("id", projectId).maybeSingle();
      if (data) setProjects((current) => current.map((project) => project.id === projectId ? { ...project, completion_percentage: Number(data.completion_percentage) } : project));
    }
    setBusy(false);
  }

  async function uploadEvidence() {
    if (!uploadFile || !projectId) { toast.error("Choose a file first."); return; }
    if (uploadFile.size > 15 * 1024 * 1024) { toast.error("Files must be 15 MB or smaller."); return; }
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error("Sign in again to upload evidence."); setBusy(false); return; }
    const isPhoto = tab === "photos";
    if (isPhoto && !uploadFile.type.startsWith("image/")) { toast.error("Choose an image file for project photos."); setBusy(false); return; }
    const safeName = uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${projectId}/${isPhoto ? "photos" : "documents"}/${crypto.randomUUID()}-${safeName}`;
    const { data: object, error: storageError } = await supabase.storage.from("municipal-project-files").upload(path, uploadFile, { contentType: uploadFile.type, upsert: false });
    if (storageError) { toast.error(storageError.message); setBusy(false); return; }
    const result = isPhoto
      ? await supabase.from("project_photos").insert({ project_id: projectId, title: uploadTitle || uploadFile.name, caption: uploadCaption || null, file_name: uploadFile.name, storage_path: object.path, uploaded_by: user.id, taken_at: new Date().toISOString() })
      : await supabase.from("project_documents").insert({ project_id: projectId, title: uploadTitle || uploadFile.name, document_type: uploadFile.type, file_name: uploadFile.name, storage_path: object.path, mime_type: uploadFile.type, file_size: uploadFile.size, uploaded_by: user.id });
    if (result.error) { await supabase.storage.from("municipal-project-files").remove([object.path]); toast.error(result.error.message); }
    else { toast.success(isPhoto ? "Project photo uploaded" : "Project document uploaded"); setUploadFile(null); setUploadTitle(""); setUploadCaption(""); await load(); }
    setBusy(false);
  }

  async function openEvidence(file: Evidence) {
    const { data, error } = await supabase.storage.from("municipal-project-files").createSignedUrl(file.storage_path, 300, { download: file.file_name });
    if (error) toast.error(error.message); else if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  const selectedProject = projects.find((item) => item.id === projectId);
  const tabs: { id: Tab; label: string; icon: typeof ListPlus; count: number }[] = [
    { id: "activities", label: "Activities", icon: ListPlus, count: activities.length }, { id: "milestones", label: "Milestones", icon: CalendarClock, count: milestones.length }, { id: "progress", label: "Monthly progress", icon: Check, count: progress.length }, { id: "documents", label: "Documents", icon: FileText, count: documents.length }, { id: "photos", label: "Photos", icon: FileImage, count: photos.length },
  ];
  const formsAllowed = (tab === "documents" || tab === "photos") ? canManageProjects || canMonitor : canManageProjects;

  return <main className="min-h-[calc(100vh-61px)] bg-[#101011] px-4 py-7 text-slate-100 sm:px-7 lg:px-10"><div className="mx-auto max-w-7xl"><header className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Implementation</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">Project delivery</h1><p className="mt-1 text-sm text-slate-400">Plan activities, monitor milestones, report monthly progress, and keep evidence in private storage.</p></div><select aria-label="Choose project" value={projectId} onChange={(event) => setProjectId(event.target.value)} className="min-w-64 rounded-lg border border-white/10 bg-[#171718] px-3 py-2.5 text-sm text-slate-100">{projects.map((project) => <option key={project.id} value={project.id}>{project.project_reference} Â· {project.name}</option>)}</select></header>
    {loading ? <div className="flex min-h-52 items-center justify-center gap-2 text-sm text-slate-400"><LoaderCircle size={18} className="animate-spin"/>Loading projectsâ€¦</div> : !projects.length ? <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center"><h2 className="font-medium">Create a project first</h2><p className="mt-2 text-sm text-slate-500">Project activities and evidence are attached to a project record.</p></div> : <><section className="mb-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-white/[0.08] bg-[#171718] p-4 sm:col-span-2"><p className="text-xs text-slate-500">Selected project</p><h2 className="mt-1 font-semibold">{selectedProject?.name}</h2><p className="mt-1 text-xs text-slate-500">{selectedProject?.project_reference} Â· {selectedProject?.status}</p></div><div className="rounded-xl border border-white/[0.08] bg-[#171718] p-4"><div className="flex items-center justify-between text-xs"><span className="text-slate-500">Reported completion</span><span className="font-semibold text-emerald-300">{selectedProject?.completion_percentage ?? 0}%</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${selectedProject?.completion_percentage ?? 0}%` }}/></div></div></section><div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]"><section className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#171718]"><nav className="flex gap-1 overflow-x-auto border-b border-white/[0.07] p-2">{tabs.map(({ id, label, icon: Icon, count }) => <button key={id} type="button" onClick={() => setTab(id)} className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium ${tab === id ? "bg-white/[0.08] text-white" : "text-slate-500 hover:bg-white/[0.04] hover:text-slate-200"}`}><Icon size={15}/>{label}<span className="text-[10px] opacity-60">{count}</span></button>)}</nav>
    <div className="divide-y divide-white/[0.06]">{tab === "activities" && activities.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><h3 className="text-sm font-medium">{item.name}</h3><p className="mt-1 text-xs text-slate-500">{item.planned_start || "Start not set"} â†’ {item.planned_end || "End not set"}{item.budget_amount ? ` Â· KES ${Number(item.budget_amount).toLocaleString()}` : ""}</p></div><span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-400">{item.status} Â· {item.completion_percentage}%</span></article>)}{tab === "milestones" && milestones.map((item) => <article key={item.id} className="flex items-center justify-between gap-3 px-5 py-4"><div><h3 className="text-sm font-medium">{item.name}</h3><p className="mt-1 text-xs text-slate-500">Target {item.target_date} Â· {item.completion_percentage}%</p></div><span className="text-xs text-slate-400">{item.status}</span></article>)}{tab === "progress" && progress.map((item) => <article key={item.id} className="px-5 py-4"><div className="flex items-center justify-between"><h3 className="text-sm font-medium">Monthly update Â· {item.update_date}</h3><span className="text-xs text-emerald-300">{item.actual_percentage}% actual / {item.planned_percentage}% planned</span></div>{item.work_completed && <p className="mt-2 text-sm text-slate-300">{item.work_completed}</p>}{item.challenges && <p className="mt-1 text-xs text-amber-200/80">Challenge: {item.challenges}</p>}{item.next_steps && <p className="mt-1 text-xs text-slate-500">Next: {item.next_steps}</p>}{item.status && <p className="mt-2 text-[11px] text-slate-500">{item.status}{item.review_comments ? ` · ${item.review_comments}` : ""}</p>}{canReviewProgress && item.status === "Submitted" && <div className="mt-3 flex flex-wrap gap-2"><input aria-label="Review comments" value={reviewComments} onChange={(event) => setReviewComments(event.target.value)} placeholder="Comments (required when returning)" className={`${cls} min-w-48 flex-1`}/><button disabled={busy} onClick={() => void reviewProgress(item.id, "Returned")} className="rounded-lg border border-amber-300/20 px-3 py-2 text-xs text-amber-200">Return</button><button disabled={busy} onClick={() => void reviewProgress(item.id, "Approved")} className="rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-[#07130e]">Approve progress</button></div>}</article>)}{(tab === "documents" ? documents : tab === "photos" ? photos : []).map((file) => <button key={file.id} type="button" onClick={() => void openEvidence(file)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-white/[0.03]"><span className="rounded-lg bg-white/[0.05] p-2 text-emerald-300">{tab === "photos" ? <FileImage size={16}/> : <FileText size={16}/>}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{file.title || file.file_name}</span><span className="mt-1 block truncate text-xs text-slate-500">{file.file_name} Â· {new Date(file.created_at).toLocaleDateString("en-KE")}</span></span><span className="text-xs text-emerald-300">Open</span></button>)}{((tab === "activities" && !activities.length) || (tab === "milestones" && !milestones.length) || (tab === "progress" && !progress.length) || (tab === "documents" && !documents.length) || (tab === "photos" && !photos.length)) && <p className="p-10 text-center text-sm text-slate-500">Nothing here yet. Add the first record using the form.</p>}</div></section>
    <aside className="h-fit rounded-2xl border border-white/[0.09] bg-[#171718] p-5"><div className="mb-4 flex items-center gap-2"><Plus size={17} className="text-emerald-300"/><h2 className="text-sm font-semibold">{tab === "activities" ? "Add activity" : tab === "milestones" ? "Add milestone" : tab === "progress" ? "Monthly progress" : tab === "photos" ? "Upload photo" : "Upload document"}</h2></div>{!formsAllowed ? <p className="text-sm text-slate-500">Your role does not have permission to add records here.</p> : tab === "activities" ? <form onSubmit={(event) => void addActivity(event)} className="space-y-3"><input name="name" required placeholder="Activity name" className={`${cls} w-full`}/><textarea name="description" rows={2} placeholder="Description / deliverable" className={`${cls} w-full`}/><input name="wbs_code" placeholder="WBS code (optional)" className={`${cls} w-full`}/><div className="grid grid-cols-2 gap-2"><input name="planned_start" type="date" aria-label="Planned start" className={`${cls} min-w-0 w-full`}/><input name="planned_end" type="date" aria-label="Planned end" className={`${cls} min-w-0 w-full`}/></div><input name="budget_amount" type="number" min="0" step="0.01" placeholder="Activity budget (KES)" className={`${cls} w-full`}/><Submit busy={busy} label="Add activity"/></form> : tab === "milestones" ? <form onSubmit={(event) => void addMilestone(event)} className="space-y-3"><input name="name" required placeholder="Milestone" className={`${cls} w-full`}/><input name="target_date" type="date" required aria-label="Target date" className={`${cls} w-full`}/><textarea name="description" rows={3} placeholder="Acceptance criteria / notes" className={`${cls} w-full`}/><Submit busy={busy} label="Add milestone"/></form> : tab === "progress" ? <form onSubmit={(event) => void addProgress(event)} className="space-y-3"><label className="block text-xs text-slate-400">Reporting date<input name="update_date" type="date" required defaultValue={new Date().toISOString().slice(0,10)} className={`${cls} mt-1.5 w-full`}/></label><div className="grid grid-cols-2 gap-2"><label className="text-xs text-slate-400">Planned %<input name="planned_percentage" type="number" required min="0" max="100" step="0.01" className={`${cls} mt-1.5 w-full`}/></label><label className="text-xs text-slate-400">Actual %<input name="actual_percentage" type="number" required min="0" max="100" step="0.01" className={`${cls} mt-1.5 w-full`}/></label></div><textarea name="work_completed" required rows={3} placeholder="Work completed this period" className={`${cls} w-full`}/><textarea name="challenges" rows={2} placeholder="Challenges / blockers" className={`${cls} w-full`}/><textarea name="next_steps" rows={2} placeholder="Next steps" className={`${cls} w-full`}/><Submit busy={busy} label="Submit monthly report"/></form> : <div className="space-y-3"><label className="block text-xs text-slate-400">Title<input value={uploadTitle} onChange={(event) => setUploadTitle(event.target.value)} placeholder="Evidence title" className={`${cls} mt-1.5 w-full`}/></label>{tab === "photos" && <label className="block text-xs text-slate-400">Caption<input value={uploadCaption} onChange={(event) => setUploadCaption(event.target.value)} placeholder="What does this photo show?" className={`${cls} mt-1.5 w-full`}/></label>}<label className="flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-white/15 bg-[#101011] px-4 py-7 text-center hover:border-emerald-300/40"><UploadCloud size={20} className="text-emerald-300"/><span className="mt-2 text-xs text-slate-300">{uploadFile?.name || "Choose file"}</span><span className="mt-1 text-[10px] text-slate-500">Private storage Â· maximum 15 MB</span><input type="file" accept={tab === "photos" ? "image/jpeg,image/png,image/webp" : ".pdf,.doc,.docx,.xls,.xlsx,.csv,image/jpeg,image/png,image/webp"} onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)} className="sr-only"/></label><button disabled={busy || !uploadFile} type="button" onClick={() => void uploadEvidence()} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#07130e] disabled:opacity-50"><UploadCloud size={16}/>{busy ? "Uploadingâ€¦" : "Upload evidence"}</button></div>}</aside></div></>}
  </div></main>;
}

function Submit({ busy, label }: { busy: boolean; label: string }) { return <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#07130e] hover:bg-emerald-300 disabled:opacity-50">{busy && <LoaderCircle className="animate-spin" size={16}/>} {label}</button>; }

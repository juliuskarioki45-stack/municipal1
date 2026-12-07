"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileDown, Printer } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

type Project = {
  id: string;
  project_reference: string;
  name: string;
  status: string;
  completion_percentage: number;
  estimated_budget: number;
  approved_budget: number | null;
  proposed_start_date: string | null;
  proposed_completion_date: string | null;
  department_id: string | null;
  category_id: string | null;
};
type Finance = {
  project_id: string;
  approved_budget: number;
  total_expenditure: number;
  remaining_budget: number;
  budget_utilization_percentage: number;
};
type ProgressUpdate = {
  id: string;
  project_id: string;
  update_date: string;
  planned_percentage: number;
  actual_percentage: number;
  work_completed: string | null;
  challenges: string | null;
  status: string;
};
type Dept = { id: string; name: string };
type Category = { id: string; name: string };
type Kind = "progress" | "financial" | "delayed" | "quarterly" | "annual";

const labels: Record<Kind, string> = {
  progress: "Project progress",
  financial: "Financial summary",
  delayed: "Delayed projects",
  quarterly: "Quarterly progress review",
  annual: "Annual report",
};

export function ReportsWorkspace({ municipalityName }: { municipalityName: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [projects, setProjects] = useState<Project[]>([]);
  const [finance, setFinance] = useState<Finance[]>([]);
  const [progressUpdates, setProgressUpdates] = useState<ProgressUpdate[]>([]);
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [kind, setKind] = useState<Kind>("progress");
  const [department, setDepartment] = useState("all");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [period, setPeriod] = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState("1");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase.from("projects").select("id,project_reference,name,status,completion_percentage,estimated_budget,approved_budget,proposed_start_date,proposed_completion_date,department_id,category_id").order("name"),
      supabase.from("project_financial_summary").select("project_id,approved_budget,total_expenditure,remaining_budget,budget_utilization_percentage"),
      supabase.from("project_progress_updates").select("id,project_id,update_date,planned_percentage,actual_percentage,work_completed,challenges,status").order("update_date", { ascending: false }),
      supabase.from("departments").select("id,name").order("name"),
      supabase.from("project_categories").select("id,name").order("name"),
    ]).then(([projectResult, financeResult, progressResult, departmentResult, categoryResult]) => {
      if (!active) return;
      const failed = [projectResult.error, financeResult.error, progressResult.error, departmentResult.error, categoryResult.error].find(Boolean);
      if (failed) toast.error(`Could not load report data: ${failed.message}`);
      setProjects((projectResult.data ?? []) as Project[]);
      setFinance((financeResult.data ?? []) as Finance[]);
      setProgressUpdates((progressResult.data ?? []) as ProgressUpdate[]);
      setDepartments((departmentResult.data ?? []) as Dept[]);
      setCategories((categoryResult.data ?? []) as Category[]);
      setLoading(false);
    });
    return () => { active = false; };
  }, [supabase]);

  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);
  const financeMap = useMemo(() => new Map(finance.map((row) => [row.project_id, row])), [finance]);
  const departmentMap = useMemo(() => new Map(departments.map((row) => [row.id, row.name])), [departments]);
  const categoryMap = useMemo(() => new Map(categories.map((row) => [row.id, row.name])), [categories]);
  const selectedYear = Number(period);
  const validYear = /^\d{4}$/.test(period) && selectedYear >= 1900 && selectedYear <= 9999;

  const matchesProjectFilters = (project: Project) =>
    (department === "all" || project.department_id === department) &&
    (category === "all" || project.category_id === category) &&
    (status === "all" || project.status === status);

  const projectRows = useMemo(() => projects.filter((project) => {
    if (!matchesProjectFilters(project)) return false;
    if (kind === "delayed") return ["Delayed", "Suspended"].includes(project.status);
    if (kind !== "annual") return true;
    if (!validYear) return false;
    const yearStart = `${period}-01-01`;
    const yearEnd = `${selectedYear + 1}-01-01`;
    const start = project.proposed_start_date ?? project.proposed_completion_date;
    const end = project.proposed_completion_date ?? project.proposed_start_date;
    return Boolean(start && end && start < yearEnd && end >= yearStart);
  }), [projects, department, category, status, kind, period, validYear, selectedYear]);

  const quarterRows = useMemo(() => {
    if (!validYear) return [];
    const firstMonth = (Number(quarter) - 1) * 3;
    const start = new Date(Date.UTC(selectedYear, firstMonth, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(selectedYear, firstMonth + 3, 1)).toISOString().slice(0, 10);
    return progressUpdates.filter((update) => {
      const project = projectMap.get(update.project_id);
      return update.update_date >= start && update.update_date < end && Boolean(project && matchesProjectFilters(project));
    });
  }, [progressUpdates, projectMap, department, category, status, quarter, validYear, selectedYear]);

  const columns = kind === "financial"
    ? ["Reference", "Project", "Status", "Approved budget (KES)", "Expenditure (KES)", "Remaining (KES)", "Budget used (%)"]
    : kind === "quarterly"
      ? ["Report date", "Reference", "Project", "Status", "Planned progress (%)", "Actual progress (%)", "Work completed", "Challenges"]
      : ["Reference", "Project", "Department", "Category", "Status", "Progress (%)", "Estimated budget (KES)", "Start date", "Completion date"];

  const data: (string | number)[][] = kind === "quarterly"
    ? quarterRows.map((update) => {
      const project = projectMap.get(update.project_id)!;
      return [update.update_date, project.project_reference, project.name, update.status, Number(update.planned_percentage), Number(update.actual_percentage), update.work_completed ?? "", update.challenges ?? ""];
    })
    : projectRows.map((project) => {
      const financial = financeMap.get(project.id);
      return kind === "financial"
        ? [project.project_reference, project.name, project.status, Number(financial?.approved_budget ?? 0), Number(financial?.total_expenditure ?? 0), Number(financial?.remaining_budget ?? 0), Number(financial?.budget_utilization_percentage ?? 0)]
        : [project.project_reference, project.name, departmentMap.get(project.department_id ?? "") ?? "—", categoryMap.get(project.category_id ?? "") ?? "—", project.status, Number(project.completion_percentage), Number(project.estimated_budget), project.proposed_start_date ?? "", project.proposed_completion_date ?? ""];
    });

  const periodLabel = kind === "quarterly" ? `Q${quarter} ${period}` : period;
  const reportTitle = kind === "quarterly" ? `${labels[kind]} · Q${quarter} ${period}` : labels[kind];
  function csvCell(value: unknown) { return `"${String(value ?? "").replaceAll('"', '""')}"`; }
  function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadCsv() {
    const content = [columns, ...data].map((row) => row.map(csvCell).join(",")).join("\r\n");
    download(new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" }), `municipal-${kind}-${periodLabel.replaceAll(" ", "-")}.csv`);
  }
  function xml(value: unknown) {
    return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
  }
  function downloadExcel() {
    const sheetName = reportTitle.replaceAll(/[\\/?*\[\]:]/g, " ").slice(0, 31);
    const rowsXml = [columns, ...data].map((row) => `<Row>${row.map((value) => `<Cell><Data ss:Type="${typeof value === "number" ? "Number" : "String"}">${xml(value)}</Data></Cell>`).join("")}</Row>`).join("");
    const workbook = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="${xml(sheetName)}"><Table>${rowsXml}</Table></Worksheet></Workbook>`;
    download(new Blob([workbook], { type: "application/vnd.ms-excel" }), `municipal-${kind}-${periodLabel.replaceAll(" ", "-")}.xls`);
  }

  return <main className="min-h-[calc(100vh-61px)] bg-[#101011] px-4 py-7 text-slate-100 sm:px-7 lg:px-10"><div className="mx-auto max-w-7xl">
    <header className="mb-6"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Insights and exports</p><h1 className="mt-2 text-2xl font-semibold">Reports</h1><p className="mt-1 text-sm text-slate-400">Export live municipality records. Use Print to save a formatted PDF from your browser.</p></header>
    <section className="mb-5 grid gap-3 rounded-2xl border border-white/[0.09] bg-[#171718] p-4 sm:grid-cols-2 xl:grid-cols-5">
      <label className="text-xs text-slate-400">Report<select value={kind} onChange={(event) => setKind(event.target.value as Kind)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-white">{Object.entries(labels).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
      <label className="text-xs text-slate-400">Department<select value={department} onChange={(event) => setDepartment(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-white"><option value="all">All departments</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="text-xs text-slate-400">Category<select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-white"><option value="all">All categories</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="text-xs text-slate-400">Status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-white"><option value="all">All statuses</option>{[...new Set(projects.map((item) => item.status))].sort().map((item) => <option key={item}>{item}</option>)}</select></label>
      {(kind === "quarterly" || kind === "annual") && <>
        <label className="text-xs text-slate-400">Year<input type="number" min="1900" max="9999" step="1" value={period} onChange={(event) => setPeriod(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-white" /></label>
        {kind === "quarterly" && <label className="text-xs text-slate-400">Quarter<select value={quarter} onChange={(event) => setQuarter(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-white">{[1, 2, 3, 4].map((item) => <option key={item} value={item}>Q{item} · {item === 1 ? "Jan–Mar" : item === 2 ? "Apr–Jun" : item === 3 ? "Jul–Sep" : "Oct–Dec"}</option>)}</select></label>}
      </>}
    </section>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">{reportTitle} · {municipalityName}</h2><p className="mt-1 text-xs text-slate-500">{data.length} {kind === "quarterly" ? "progress updates" : "projects"} · {periodLabel}</p></div><div className="flex gap-2"><button onClick={downloadExcel} disabled={loading || !data.length} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] disabled:opacity-40"><FileDown size={15}/>Excel</button><button onClick={downloadCsv} disabled={loading || !data.length} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] disabled:opacity-40"><Download size={15}/>CSV</button><button onClick={() => window.print()} disabled={loading || !data.length} className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-[#07130e] disabled:opacity-40"><Printer size={15}/>Print / PDF</button></div></div>
    <section className="overflow-x-auto rounded-2xl border border-white/[0.09] bg-[#171718] print:bg-white"><table className="w-full min-w-[860px] text-left text-xs print:text-black"><thead><tr>{columns.map((column) => <th key={column} className="border-b border-white/[0.08] px-4 py-3 font-semibold text-slate-400 print:text-black">{column}</th>)}</tr></thead><tbody>{data.map((row, index) => <tr key={`${String(row[0])}-${index}`} className="hover:bg-white/[0.02]">{row.map((cell, cellIndex) => <td key={`${index}-${cellIndex}`} className="border-b border-white/[0.05] px-4 py-3 text-slate-300 print:text-black">{String(cell || "—")}</td>)}</tr>)}</tbody></table>{loading && <p className="p-8 text-center text-sm text-slate-400">Preparing report…</p>}{!loading && !data.length && <p className="p-8 text-center text-sm text-slate-500">{kind === "quarterly" ? "No progress updates match this quarter and these filters." : "No records match these filters."}</p>}</section>
    <style jsx global>{`@media print { body { background:#fff !important; } aside, header, nav, button, select, input { display:none !important; } main { min-height:auto !important; background:#fff !important; color:#111 !important; padding:12px !important; } section { break-inside:avoid; } table { min-width:0 !important; } th,td { border-color:#ddd !important; } }`}</style>
  </div></main>;
}

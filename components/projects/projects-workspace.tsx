"use client";

import {
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { createClient } from "@/lib/supabase/client";

const PROJECT_STATUSES = [
  "Draft", "Submitted", "Under Department Review", "Under Financial Review",
  "Pending Final Approval", "Returned for Corrections", "Rejected", "Approved", "Planned",
  "Ongoing", "Delayed", "Suspended", "Completed", "Under Evaluation", "Closed",
  "Proposed",
  "Pending Approval",
] as const;

const projectFormSchema = z
  .object({
    project_reference: z.string().trim().min(2, "Enter a project reference"),
    name: z.string().trim().min(2, "Project name must have at least 2 characters"),
    category_id: z.string(),
    department_id: z.string().min(1, "Assign a department before saving"),
    description: z.string(),
    location: z.string(),
    estimated_budget: z.number().min(0, "Estimated budget cannot be negative"),
    proposed_start_date: z.string(),
    proposed_completion_date: z.string(),
    is_public: z.boolean(),
    public_summary: z.string(),
  })
  .refine(
    (values) =>
      !values.proposed_start_date ||
      !values.proposed_completion_date ||
      values.proposed_completion_date >= values.proposed_start_date,
    {
      message: "Completion date must be on or after the proposed start date",
      path: ["proposed_completion_date"],
    },
  );

type ProjectFormValues = z.infer<typeof projectFormSchema>;
type ProjectStatus = (typeof PROJECT_STATUSES)[number];
type ProjectRow = {
  id: string;
  project_reference: string;
  name: string;
  category_id: string | null;
  department_id: string | null;
  description: string | null;
  location: string | null;
  estimated_budget: number;
  proposed_start_date: string | null;
  proposed_completion_date: string | null;
  completion_percentage: number;
  status: ProjectStatus;
  is_public: boolean;
  public_summary: string | null;
  created_at: string;
};
type CategoryRow = { id: string; name: string };
type DepartmentRow = { id: string; name: string };
type ViewMode = "list" | "board";
type SortField = "name" | "project_reference" | "status" | "created_at";

const PAGE_SIZE = 12;
const DEFAULT_VALUES: ProjectFormValues = {
  project_reference: "",
  name: "",
  category_id: "",
  description: "",
  location: "",
  estimated_budget: 0,
  proposed_start_date: "",
  proposed_completion_date: "",
  is_public: false,
  public_summary: "",
  department_id: "",
};

const statusStyles: Record<ProjectStatus, string> = {
  Draft: "bg-slate-100 text-slate-700",
  Submitted: "bg-sky-50 text-sky-800",
  "Under Department Review": "bg-violet-50 text-violet-800",
  "Under Financial Review": "bg-indigo-50 text-indigo-800",
  "Pending Final Approval": "bg-amber-50 text-amber-800",
  "Returned for Corrections": "bg-orange-50 text-orange-800",
  Rejected: "bg-rose-50 text-rose-800",
  Planned: "bg-cyan-50 text-cyan-800",
  Suspended: "bg-orange-50 text-orange-800",
  "Under Evaluation": "bg-purple-50 text-purple-800",
  Closed: "bg-slate-200 text-slate-700",
  Proposed: "bg-slate-100 text-slate-700",
  "Pending Approval": "bg-amber-50 text-amber-800",
  Approved: "bg-blue-50 text-blue-800",
  Ongoing: "bg-emerald-50 text-emerald-800",
  Completed: "bg-green-100 text-green-800",
  Delayed: "bg-rose-50 text-rose-800",
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(value);
}

function ProjectEditor({
  project,
  categories,
  departments,
  onClose,
  onSave,
  canPublish,
}: {
  project: ProjectRow | null;
  categories: CategoryRow[];
  departments: DepartmentRow[];
  onClose: () => void;
  onSave: (values: ProjectFormValues) => Promise<void>;
  canPublish: boolean;
}) {
  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    defaultValues: project
      ? {
          project_reference: project.project_reference,
          name: project.name,
          category_id: project.category_id ?? "",
          department_id: project.department_id ?? "",
          description: project.description ?? "",
          location: project.location ?? "",
          estimated_budget: Number(project.estimated_budget ?? 0),
          proposed_start_date: project.proposed_start_date ?? "",
          proposed_completion_date: project.proposed_completion_date ?? "",
          is_public: project.is_public,
          public_summary: project.public_summary ?? "",
        }
      : DEFAULT_VALUES,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 sm:items-center sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-editor-title"
        className="max-h-[94vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:max-w-2xl sm:rounded-2xl"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <div>
            <h2 id="project-editor-title" className="text-lg font-semibold text-slate-900">
              {project ? "Edit project" : "Create project"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Project information is saved directly to your municipality database.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project editor"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={19} />
          </button>
        </header>

        <form className="space-y-4 p-5" onSubmit={form.handleSubmit(onSave)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              Project name <span className="text-rose-600">*</span>
              <input
                {...form.register("name")}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none transition focus:border-navy focus:ring-2 focus:ring-blue-100"
                placeholder="e.g. East Ward road rehabilitation"
              />
              {form.formState.errors.name && (
                <span className="mt-1 block text-xs text-rose-600">
                  {form.formState.errors.name.message}
                </span>
              )}
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Department <span className="text-rose-600">*</span>
              <select {...form.register("department_id")} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-navy focus:ring-2 focus:ring-blue-100">
                <option value="">Select a department</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
              {form.formState.errors.department_id && <span className="mt-1 block text-xs text-rose-600">{form.formState.errors.department_id.message}</span>}
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Project reference <span className="text-rose-600">*</span>
              <input
                {...form.register("project_reference")}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none transition focus:border-navy focus:ring-2 focus:ring-blue-100"
                placeholder="e.g. PRJ-2026-001"
              />
              {form.formState.errors.project_reference && (
                <span className="mt-1 block text-xs text-rose-600">
                  {form.formState.errors.project_reference.message}
                </span>
              )}
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Category
              <select
                {...form.register("category_id")}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-navy focus:ring-2 focus:ring-blue-100"
              >
                <option value="">Select a category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Location
              <input
                {...form.register("location")}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-navy focus:ring-2 focus:ring-blue-100"
                placeholder="Ward, village, or site"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Estimated budget (KES)
              <input
                type="number"
                min="0"
                step="0.01"
                {...form.register("estimated_budget", { valueAsNumber: true })}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-navy focus:ring-2 focus:ring-blue-100"
              />
              {form.formState.errors.estimated_budget && (
                <span className="mt-1 block text-xs text-rose-600">
                  {form.formState.errors.estimated_budget.message}
                </span>
              )}
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Proposed start
              <input
                type="date"
                {...form.register("proposed_start_date")}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-navy focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Proposed completion
              <input
                type="date"
                {...form.register("proposed_completion_date")}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-navy focus:ring-2 focus:ring-blue-100"
              />
              {form.formState.errors.proposed_completion_date && (
                <span className="mt-1 block text-xs text-rose-600">
                  {form.formState.errors.proposed_completion_date.message}
                </span>
              )}
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Description
            <textarea
              rows={4}
              {...form.register("description")}
              className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-navy focus:ring-2 focus:ring-blue-100"
              placeholder="What work will this project deliver?"
            />
          </label>
          {canPublish && project && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <label className="flex items-start gap-3 text-sm font-semibold text-slate-800">
                <input type="checkbox" {...form.register("is_public")} className="mt-0.5 size-4 accent-emerald-700" />
                Publish this project on the public dashboard
              </label>
              <p className="ml-7 mt-1 text-xs leading-5 text-slate-500">Only approved projects can be published. Internal financial data and private files stay hidden.</p>
              <label className="mt-3 block text-xs font-medium text-slate-600">Public summary
                <textarea rows={3} maxLength={600} {...form.register("public_summary")} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-emerald-600" placeholder="A short update suitable for residents and the public" />
              </label>
            </section>
          )}
          <footer className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-[#24466f] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {form.formState.isSubmitting && <LoaderCircle size={16} className="animate-spin" />}
              {project ? "Save changes" : "Create project"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export function ProjectsWorkspace({
  canManageProjects,
  canPublish = false,
}: {
  canManageProjects: boolean;
  canPublish?: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const requestId = useRef(0);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [sortField, setSortField] = useState<SortField>("created_at");
  const [sortAscending, setSortAscending] = useState(false);
  const [page, setPage] = useState(0);
  const [view, setView] = useState<ViewMode>("list");
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<ProjectRow | null>(null);

  const loadProjects = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setErrorMessage("");

    let query = supabase
      .from("projects")
      .select(
        "id,project_reference,name,category_id,department_id,description,location,estimated_budget,proposed_start_date,proposed_completion_date,completion_percentage,status,is_public,public_summary,created_at",
        { count: "exact" },
      )
      .order(sortField, { ascending: sortAscending });

    if (search.trim()) query = query.ilike("name", `%${search.trim()}%`);
    if (statusFilter !== "All statuses") query = query.eq("status", statusFilter);
    if (categoryFilter !== "All categories") query = query.eq("category_id", categoryFilter);

    const { data, error, count } = await query.range(
      page * PAGE_SIZE,
      (page + 1) * PAGE_SIZE - 1,
    );

    if (currentRequest !== requestId.current) return;
    if (error) {
      setErrorMessage(error.message);
      setProjects([]);
      setTotalCount(0);
    } else {
      setProjects((data ?? []) as ProjectRow[]);
      setTotalCount(count ?? 0);
    }
    setLoading(false);
  }, [categoryFilter, page, search, sortAscending, sortField, statusFilter, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProjects();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  useEffect(() => {
    let isActive = true;
    async function loadCategories() {
      const { data, error } = await supabase
        .from("project_categories")
        .select("id,name")
        .eq("active", true)
        .order("name");
      if (!isActive) return;
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      setCategories((data ?? []) as CategoryRow[]);
    }
    void loadCategories();
    return () => {
      isActive = false;
    };
  }, [supabase]);

  useEffect(() => {
    let active = true;
    void supabase.from("departments").select("id,name").eq("active", true).order("name").then(({ data, error }) => {
      if (!active) return;
      if (error) setErrorMessage(error.message);
      else setDepartments((data ?? []) as DepartmentRow[]);
    });
    return () => { active = false; };
  }, [supabase]);

  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );

  function resetToFirstPage(action: () => void) {
    action();
    setPage(0);
  }

  async function saveProject(values: ProjectFormValues) {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      toast.error(userError?.message ?? "Your session has expired. Sign in again.");
      return;
    }

    const projectData = {
      project_reference: values.project_reference.trim(),
      name: values.name.trim(),
      category_id: values.category_id || null,
      department_id: values.department_id,
      description: values.description.trim() || null,
      location: values.location.trim() || null,
      estimated_budget: values.estimated_budget,
      proposed_start_date: values.proposed_start_date || null,
      proposed_completion_date: values.proposed_completion_date || null,
      ...(canPublish ? { is_public: values.is_public, public_summary: values.public_summary.trim() || null } : {}),
    };

    const result = selectedProject
      ? await supabase
          .from("projects")
          .update(projectData)
          .eq("id", selectedProject.id)
          .select("id")
          .maybeSingle()
      : await supabase
          .from("projects")
          .insert({ ...projectData, status: "Draft", created_by: user.id, project_manager_id: user.id })
          .select("id")
          .maybeSingle();

    if (result.error) {
      toast.error(result.error.message);
      return;
    }
    if (!result.data) {
      toast.error("The project was not saved. Check your role permissions and try again.");
      return;
    }

    toast.success(selectedProject ? "Project updated" : "Project created");
    setEditorOpen(false);
    setSelectedProject(null);
    if (!selectedProject) setPage(0);
    await loadProjects();
  }

  async function submitForReview(project: ProjectRow) {
    const { error } = await supabase.rpc("submit_project_for_review", { p_project_id: project.id });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`${project.project_reference} submitted for department and finance review`);
    await loadProjects();
  }

  async function deleteProject(project: ProjectRow) {
    const confirmed = window.confirm(
      `Delete "${project.name}" (${project.project_reference})? This cannot be undone.`,
    );
    if (!confirmed) return;

    const { data, error } = await supabase
      .from("projects")
      .delete()
      .eq("id", project.id)
      .select("id")
      .maybeSingle();
    if (error) {
      toast.error(error.message);
      return;
    }
    if (!data) {
      toast.error("The project was not deleted. Check your role permissions and try again.");
      return;
    }

    toast.success("Project deleted");
    if (projects.length === 1 && page > 0) setPage(page - 1);
    else await loadProjects();
  }

  function toggleSort(field: SortField) {
    if (field === sortField) setSortAscending((current) => !current);
    else {
      setSortField(field);
      setSortAscending(true);
    }
  }

  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const statusColumns = useMemo(
    () =>
      PROJECT_STATUSES.map((status) => ({
        status,
        projects: projects.filter((project) => project.status === status),
      })),
    [projects],
  );

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-7 sm:py-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-government">
              Workspace
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Projects</h1>
            <p className="mt-2 text-sm text-slate-600">
              Plan, organize, and track your municipality’s development work.
            </p>
          </div>
          {canManageProjects && (
            <button
              type="button"
              onClick={() => {
                setSelectedProject(null);
                setEditorOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#24466f]"
            >
              <Plus size={18} />
              New project
            </button>
          )}
        </header>

        <section className="mt-7 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="relative min-w-0 flex-1 xl:max-w-md">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(event) => resetToFirstPage(() => setSearch(event.target.value))}
                placeholder="Search project names..."
                aria-label="Search project names"
                className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-navy focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(event) => resetToFirstPage(() => setStatusFilter(event.target.value))}
                aria-label="Filter by status"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-navy"
              >
                <option>All statuses</option>
                {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
              <select
                value={categoryFilter}
                onChange={(event) => resetToFirstPage(() => setCategoryFilter(event.target.value))}
                aria-label="Filter by category"
                className="max-w-56 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-navy"
              >
                <option>All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
              <div className="flex rounded-lg border border-slate-200 p-1" aria-label="Project view">
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={view === "list"}
                  onClick={() => setView("list")}
                  className={`rounded-md p-1.5 ${view === "list" ? "bg-blue-50 text-navy" : "text-slate-400 hover:text-slate-700"}`}
                >
                  <List size={18} />
                </button>
                <button
                  type="button"
                  aria-label="Board view"
                  aria-pressed={view === "board"}
                  onClick={() => setView("board")}
                  className={`rounded-md p-1.5 ${view === "board" ? "bg-blue-50 text-navy" : "text-slate-400 hover:text-slate-700"}`}
                >
                  <LayoutGrid size={18} />
                </button>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div role="alert" className="m-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              Could not load or save project data: {errorMessage}
            </div>
          )}

          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
              <LoaderCircle size={18} className="animate-spin" />
              Loading projects...
            </div>
          ) : totalCount === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-navy">
                <Plus size={23} />
              </span>
              <h2 className="mt-4 font-semibold text-slate-900">
                {search || statusFilter !== "All statuses" || categoryFilter !== "All categories"
                  ? "No projects match these filters"
                  : "Start with your first project"}
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                {canManageProjects
                  ? "Create a project to begin tracking scope, budget, schedule, and implementation."
                  : "No project records are available for your account yet."}
              </p>
              {canManageProjects &&
                !search &&
                statusFilter === "All statuses" &&
                categoryFilter === "All categories" && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProject(null);
                      setEditorOpen(true);
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-[#24466f]"
                  >
                    <Plus size={17} /> Create first project
                  </button>
                )}
            </div>
          ) : view === "list" ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">
                      <button type="button" onClick={() => toggleSort("name")} className="inline-flex items-center gap-1">
                        Project <SortIcon active={sortField === "name"} ascending={sortAscending} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button type="button" onClick={() => toggleSort("project_reference")} className="inline-flex items-center gap-1">
                        Reference <SortIcon active={sortField === "project_reference"} ascending={sortAscending} />
                      </button>
                    </th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">
                      <button type="button" onClick={() => toggleSort("status")} className="inline-flex items-center gap-1">
                        Status <SortIcon active={sortField === "status"} ascending={sortAscending} />
                      </button>
                    </th>
                    <th className="px-4 py-3">Progress</th>
                    <th className="px-4 py-3 text-right">Estimated budget</th>
                    {canManageProjects && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {projects.map((project) => (
                    <tr key={project.id} className="group hover:bg-slate-50/80">
                      <td className="max-w-xs px-5 py-4">
                        <p className="truncate font-semibold text-slate-900">{project.name}</p>
                        {project.location && <p className="mt-1 truncate text-xs text-slate-500">{project.location}</p>}
                      </td>
                      <td className="px-4 py-4 text-slate-600">{project.project_reference}</td>
                      <td className="px-4 py-4 text-slate-600">
                        {project.category_id ? categoryNames.get(project.category_id) ?? "—" : "—"}
                      </td>
                      <td className="px-4 py-4">
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[project.status]}`}>
                          {project.status}
                        </span>
                      </td>
                      <td className="w-40 px-4 py-4">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${project.completion_percentage}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-xs text-slate-500">{project.completion_percentage}%</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">
                        {formatCurrency(Number(project.estimated_budget))}
                      </td>
                      {canManageProjects && (
                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-1">
                            {canManageProjects && ["Draft", "Proposed", "Returned for Corrections"].includes(project.status) && (
                              <button type="button" onClick={() => void submitForReview(project)} title="Submit for review" aria-label={`Submit ${project.name} for review`} className="rounded-md p-2 text-emerald-700 hover:bg-emerald-50">
                                <Send size={16} />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Edit ${project.name}`}
                              onClick={() => {
                                setSelectedProject(project);
                                setEditorOpen(true);
                              }}
                              className="rounded-md p-2 text-slate-500 hover:bg-blue-50 hover:text-navy"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${project.name}`}
                              onClick={() => void deleteProject(project)}
                              className="rounded-md p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid gap-4 overflow-x-auto p-4 md:grid-cols-2 2xl:grid-cols-3">
              {statusColumns.map(({ status, projects: columnProjects }) => (
                <section key={status} className="min-w-64 rounded-xl bg-slate-50 p-3">
                  <header className="mb-3 flex items-center justify-between">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[status]}`}>
                      {status}
                    </span>
                    <span className="text-xs text-slate-500">{columnProjects.length}</span>
                  </header>
                  <div className="space-y-2">
                    {columnProjects.map((project) => (
                      <article key={project.id} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                        <p className="text-sm font-semibold text-slate-900">{project.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{project.project_reference}</p>
                        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="truncate">{project.category_id ? categoryNames.get(project.category_id) ?? "Uncategorized" : "Uncategorized"}</span>
                          <span>{project.completion_percentage}%</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{ width: `${project.completion_percentage}%` }}
                          />
                        </div>
                        {canManageProjects && (
                          <div className="mt-2 flex justify-end gap-1 border-t border-slate-100 pt-2">
                            <button
                              type="button"
                              aria-label={`Edit ${project.name}`}
                              onClick={() => {
                                setSelectedProject(project);
                                setEditorOpen(true);
                              }}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-navy"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${project.name}`}
                              onClick={() => void deleteProject(project)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                    {columnProjects.length === 0 && (
                      <p className="rounded-lg border border-dashed border-slate-200 px-3 py-5 text-center text-xs text-slate-400">
                        No projects
                      </p>
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}

          {!loading && totalCount > 0 && (
            <footer className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <span>
                Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <span className="px-1">Page {page + 1} of {pageCount}</span>
                <button
                  type="button"
                  disabled={page + 1 >= pageCount}
                  onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>
            </footer>
          )}
        </section>

        {editorOpen && canManageProjects && (
          <ProjectEditor
            project={selectedProject}
            categories={categories}
            departments={departments}
            onClose={() => {
              setEditorOpen(false);
              setSelectedProject(null);
            }}
            onSave={saveProject}
            canPublish={canPublish}
          />
        )}
      </div>
    </main>
  );
}

function SortIcon({ active, ascending }: { active: boolean; ascending: boolean }) {
  if (!active) return <ArrowDownWideNarrow size={13} className="opacity-40" aria-hidden="true" />;
  return ascending
    ? <ArrowUpWideNarrow size={13} aria-hidden="true" />
    : <ArrowDownWideNarrow size={13} aria-hidden="true" />;
}

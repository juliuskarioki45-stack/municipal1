import {
  Activity,
  AlertTriangle,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Wallet,
} from "lucide-react";
import { redirect } from "next/navigation";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { MetricCard } from "@/components/dashboard/metric-card";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

type ProjectSummary = {
  total_projects: number | null;
  proposed_projects: number | null;
  awaiting_approval_projects: number | null;
  approved_projects: number | null;
  ongoing_projects: number | null;
  completed_projects: number | null;
  delayed_projects: number | null;
  overall_completion_percentage: number | null;
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function SetupMessage({
  title,
  message,
  detail,
}: {
  title: string;
  message: string;
  detail?: string;
}) {
  return (
    <main className="min-h-screen bg-slate-50 p-5 sm:p-8">
      <div className="mx-auto max-w-3xl rounded-xl border border-amber-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
            {detail && (
              <details className="mt-4 text-sm text-slate-500">
                <summary className="cursor-pointer font-medium">Technical details</summary>
                <pre className="mt-2 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">
                  {detail}
                </pre>
              </details>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: roleAssignments, error: roleError } = await supabase
    .from("user_roles")
    .select("role_id")
    .eq("user_id", user.id);

  if (roleError) {
    return (
      <SetupMessage
        title="Database setup is incomplete"
        message="The dashboard could not read your application role. Apply all SQL migration files from supabase/migrations in filename order, then refresh this page."
        detail={roleError.message}
      />
    );
  }

  if (!roleAssignments?.length) {
    return (
      <SetupMessage
        title="Your account needs an application role"
        message="You are signed in, but this account has not been assigned a system role yet. Assign the initial Super Administrator role in the Supabase SQL Editor. The bootstrap SQL and exact steps are in supabase/README.md."
      />
    );
  }

  const roleIds = roleAssignments.map((assignment) => assignment.role_id);
  const [roleResult, municipalityResult] = await Promise.all([
    supabase.from("roles").select("name").in("id", roleIds),
    supabase.from("municipality_settings").select("municipality_name").limit(1).maybeSingle(),
  ]);

  const [
    projectSummaryResult,
    financialTotalsResult,
    categorySummaryResult,
    recentProjectsResult,
    upcomingDeadlinesResult,
  ] = await Promise.all([
    supabase.from("project_dashboard_summary").select("*").maybeSingle(),
    supabase.from("project_financial_totals").select("*").maybeSingle(),
    supabase
      .from("project_category_summary")
      .select("*")
      .order("project_count", { ascending: false })
      .limit(6),
    supabase
      .from("projects")
      .select("id,project_reference,name,status,completion_percentage,created_at")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("projects")
      .select("id,project_reference,name,status,proposed_completion_date")
      .gte("proposed_completion_date", new Date().toISOString().slice(0, 10))
      .lte(
        "proposed_completion_date",
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      )
      .neq("status", "Completed")
      .order("proposed_completion_date", { ascending: true })
      .limit(5),
  ]);

  const failedQuery = [
    roleResult.error,
    municipalityResult.error,
    projectSummaryResult.error,
    financialTotalsResult.error,
    categorySummaryResult.error,
    recentProjectsResult.error,
    upcomingDeadlinesResult.error,
  ].find(Boolean);

  if (failedQuery) {
    return (
      <SetupMessage
        title="Dashboard data could not be loaded"
        message="Check that all Supabase migrations have been applied and that your assigned role is active. Refresh after correcting the database setup."
        detail={failedQuery.message}
      />
    );
  }

  const summary = projectSummaryResult.data as ProjectSummary | null;
  const finance = financialTotalsResult.data;
  const projects = recentProjectsResult.data ?? [];
  const upcomingDeadlines = upcomingDeadlinesResult.data ?? [];
  const roleNames = (roleResult.data ?? []).map((role) =>
    role.name.replaceAll("_", " "),
  );
  const statusData = [
    { name: "Draft / proposed", count: Number(summary?.proposed_projects ?? 0) },
    { name: "In review", count: Number(summary?.awaiting_approval_projects ?? 0) },
    { name: "Approved / planned", count: Number(summary?.approved_projects ?? 0) },
    { name: "Ongoing", count: Number(summary?.ongoing_projects ?? 0) },
    { name: "Completed", count: Number(summary?.completed_projects ?? 0) },
    { name: "Delayed / suspended", count: Number(summary?.delayed_projects ?? 0) },
  ];
  const categoryData = (categorySummaryResult.data ?? []).map((category) => ({
    name: category.category_name,
    count: Number(category.project_count),
  }));
  const municipalityName =
    municipalityResult.data?.municipality_name || "Municipality";

  return (
    <WorkspaceShell
      active="dashboard"
      email={user.email ?? ""}
      roleNames={roleNames}
      municipalityName={municipalityName}
    >
      <main className="min-h-screen bg-slate-50 p-5 sm:p-8">
        <div className="mx-auto max-w-7xl space-y-7">
        <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-government">
              {municipalityName}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-navy">
              Project dashboard
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Live overview of projects, budgets, and upcoming deadlines.
            </p>
          </div>
          <div className="text-sm text-slate-600 sm:text-right">
            <p>{user.email}</p>
            <p className="mt-1 capitalize">{roleNames.join(", ")}</p>
          </div>
        </header>

        <section aria-label="Project and financial summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Total projects"
            value={String(summary?.total_projects ?? 0)}
            detail={`${summary?.proposed_projects ?? 0} draft or proposed`}
            icon={Briefcase}
          />
          <MetricCard
            label="Awaiting approval"
            value={String(summary?.awaiting_approval_projects ?? 0)}
            detail="Department, finance, and final review"
            icon={Clock3}
            accent="amber"
          />
          <MetricCard
            label="Ongoing projects"
            value={String(summary?.ongoing_projects ?? 0)}
            detail={`${summary?.delayed_projects ?? 0} delayed`}
            icon={Activity}
            accent="green"
          />
          <MetricCard
            label="Completed projects"
            value={String(summary?.completed_projects ?? 0)}
            detail={`${Number(summary?.overall_completion_percentage ?? 0).toFixed(1)}% average completion`}
            icon={CheckCircle2}
            accent="green"
          />
          <MetricCard
            label="Approved budget"
            value={formatCurrency(Number(finance?.approved_budget ?? 0))}
            detail="Approved project budgets"
            icon={CircleDollarSign}
          />
          <MetricCard
            label="Total expenditure"
            value={formatCurrency(Number(finance?.total_expenditure ?? 0))}
            detail="Recorded expenditure"
            icon={Wallet}
            accent="amber"
          />
          <MetricCard
            label="Remaining budget"
            value={formatCurrency(Number(finance?.remaining_budget ?? 0))}
            detail="Approved budget less expenditure"
            icon={CircleDollarSign}
            accent="green"
          />
          <MetricCard
            label="Approved projects"
            value={String(summary?.approved_projects ?? 0)}
            detail="Approved and not yet ongoing"
            icon={CalendarDays}
          />
        </section>

        <DashboardCharts statusData={statusData} categoryData={categoryData} />

        <div className="grid gap-5 xl:grid-cols-2">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-semibold text-slate-900">Recent projects</h2>
                <p className="mt-1 text-xs text-slate-500">Latest registered projects</p>
              </div>
              <Briefcase className="text-slate-400" size={19} aria-hidden="true" />
            </div>
            {projects.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">No projects have been registered.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {projects.map((project) => (
                  <li key={project.id} className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{project.name}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {project.project_reference} · {project.completion_percentage}% complete
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      {project.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-semibold text-slate-900">Upcoming deadlines</h2>
                <p className="mt-1 text-xs text-slate-500">Completion dates in the next 30 days</p>
              </div>
              <CalendarDays className="text-slate-400" size={19} aria-hidden="true" />
            </div>
            {upcomingDeadlines.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">No upcoming deadlines in the next 30 days.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcomingDeadlines.map((project) => (
                  <li key={project.id} className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{project.name}</p>
                      <p className="mt-1 text-xs text-slate-500">{project.project_reference}</p>
                    </div>
                    <span className="shrink-0 text-sm font-medium text-amber-700">
                      {project.proposed_completion_date
                        ? formatDate(project.proposed_completion_date)
                        : "Date not set"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        </div>
      </main>
    </WorkspaceShell>
  );
}

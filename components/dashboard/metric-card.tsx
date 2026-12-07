import type { LucideIcon } from "lucide-react";

export function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  accent = "navy",
}: {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  accent?: "navy" | "green" | "amber" | "red";
}) {
  const accentClasses = {
    navy: "bg-blue-50 text-navy",
    green: "bg-green-50 text-green-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-700",
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
        </div>
        <span className={`rounded-lg p-2.5 ${accentClasses[accent]}`}>
          <Icon aria-hidden="true" size={20} />
        </span>
      </div>
      {detail && <p className="mt-3 text-xs text-slate-500">{detail}</p>}
    </section>
  );
}
